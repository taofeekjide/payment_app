import { Router } from "express";
import bcrypt from "bcrypt";
import { createHash, randomInt } from "node:crypto";
import { pool } from "../db.js";
import { sendEmail } from "../services/emailService.js";

const router = Router();

const CODE_EXPIRY_MINUTES = 30;
const MAX_CODE_ATTEMPTS = 5;
const MIN_RESEND_INTERVAL_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;

type CodePurpose = "verification" | "password_reset";

type CodeResult = "sent" | "failed" | "rate_limited";

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function generateCode(): string {
  return randomInt(0, 100_000_000).toString().padStart(8, "0");
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };

  return value.replace(
    /[&<>"']/g,
    (character) => entities[character] ?? character,
  );
}

function getCodeTable(purpose: CodePurpose): string {
  return purpose === "verification"
    ? "email_verification_tokens"
    : "password_reset_tokens";
}

function getEmailContent(purpose: CodePurpose, name: string, code: string) {
  const isVerification = purpose === "verification";
  const safeName = escapeHtml(name);

  const subject = isVerification
    ? "PayFlow - Verify your email address"
    : "PayFlow - Password reset code";

  const heading = isVerification
    ? "Verify your email address"
    : "Reset your password";

  const introduction = isVerification
    ? "Welcome to PayFlow! Use the code below to verify your email address."
    : "We received a request to reset your PayFlow password. Use the code below to continue.";

  const instruction = isVerification
    ? "Enter this code on the PayFlow email verification page."
    : "Enter this code on the PayFlow password reset page.";

  return {
    subject,
    text: `
Hello ${name},

${heading}

${introduction}

Your 8-digit code is: ${code}

${instruction}

This code expires in 30 minutes and can only be used once.

${
  isVerification
    ? "If you did not create a PayFlow account, you can ignore this email."
    : "If you did not request a password reset, you can ignore this email."
}

PayFlow Team.
    `,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033; background: #f8fafc;">
        <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
          <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
        </div>

        <div style="background: #ffffff; padding: 30px; margin-top: 20px; border-radius: 12px;">
          <h2>${heading}</h2>

          <p>Hello ${safeName},</p>

          <p>${introduction}</p>

          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 22px; text-align: center; margin: 28px 0;">
            <p style="color: #64748b; font-size: 13px; margin: 0 0 10px;">
              YOUR VERIFICATION CODE
            </p>

            <div style="font-size: 32px; letter-spacing: 7px; font-weight: bold; color: #047857;">
              ${code}
            </div>
          </div>

          <p>${instruction}</p>

          <p style="color: #64748b; font-size: 13px;">
            This code expires in 30 minutes and can only be used once.
            You have a maximum of five attempts.
          </p>

          <p>
            ${
              isVerification
                ? "If you did not create a PayFlow account, you can ignore this email."
                : "If you did not request a password reset, you can ignore this email."
            }
          </p>

          <p>PayFlow Team.</p>
        </div>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 20px;">
          This is an automated notification from PayFlow.
        </p>
      </div>
    `,
  };
}

async function issueCode(input: {
  userId: string;
  fullName: string;
  email: string;
  purpose: CodePurpose;
}): Promise<CodeResult> {
  const table = getCodeTable(input.purpose);

  // Limit code requests to one per minute and five per hour.
  const rateResult = await pool.query(
    `SELECT
       COUNT(*)::int AS request_count,
       MAX(created_at) AS last_created_at
     FROM ${table}
     WHERE user_id = $1
       AND created_at > NOW() - INTERVAL '1 hour'`,
    [input.userId],
  );

  const requestCount = rateResult.rows[0].request_count as number;
  const lastCreatedAt = rateResult.rows[0].last_created_at as
    | Date
    | string
    | null;

  if (requestCount >= MAX_CODES_PER_HOUR) {
    return "rate_limited";
  }

  if (lastCreatedAt) {
    const lastSentTime = new Date(lastCreatedAt).getTime();
    const elapsedSeconds = (Date.now() - lastSentTime) / 1000;

    if (elapsedSeconds < MIN_RESEND_INTERVAL_SECONDS) {
      return "rate_limited";
    }
  }

  const code = generateCode();
  const codeHash = hashCode(code);

  // Invalidate all previous unused codes.
  await pool.query(
    `UPDATE ${table}
     SET used_at = NOW()
     WHERE user_id = $1 AND used_at IS NULL`,
    [input.userId],
  );

  await pool.query(
    `INSERT INTO ${table} (
       user_id,
       token_hash,
       expires_at,
       failed_attempts
     )
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 minute'), 0)`,
    [input.userId, codeHash, CODE_EXPIRY_MINUTES],
  );

  const emailContent = getEmailContent(input.purpose, input.fullName, code);

  try {
    const sent = await sendEmail({
      to: input.email,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });

    if (!sent) {
      await pool.query(`DELETE FROM ${table} WHERE token_hash = $1`, [
        codeHash,
      ]);

      return "failed";
    }

    return "sent";
  } catch (error) {
    await pool
      .query(`DELETE FROM ${table} WHERE token_hash = $1`, [codeHash])
      .catch(() => undefined);

    throw error;
  }
}

function validEmail(email: string): boolean {
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validCode(code: unknown): code is string {
  return typeof code === "string" && /^\d{8}$/.test(code);
}

const verificationGenericMessage =
  "If an unverified account exists with that email, a verification code has been sent.";

const passwordResetGenericMessage =
  "If an account exists with that email, a password reset code has been sent.";

// REGISTER
router.post("/register", async (req, res) => {
  try {
    const { fullName, email, password } = req.body ?? {};

    if (
      typeof fullName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "Name, email, and password are required.",
      });
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || cleanName.length > 200) {
      return res.status(400).json({
        message: "Name must be between 1 and 200 characters.",
      });
    }

    if (!validEmail(cleanEmail)) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    if (password.length < 8 || password.length > 200) {
      return res.status(400).json({
        message: "Password must be between 8 and 200 characters.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, full_name, email, role, status, created_at`,
      [cleanName, cleanEmail, passwordHash],
    );

    const newUser = result.rows[0];

    let emailSent = false;

    try {
      const codeResult = await issueCode({
        userId: newUser.id,
        fullName: newUser.full_name,
        email: newUser.email,
        purpose: "verification",
      });

      emailSent = codeResult === "sent";
    } catch (emailError) {
      console.error("Verification email failed:", emailError);
    }

    return res.status(201).json({
      message: emailSent
        ? "Account created successfully. Please check your email for your verification code."
        : "Account created, but the verification code could not be sent. Please request another code.",
      user: newUser,
      emailVerificationRequired: true,
      emailSent,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return res.status(409).json({
        message: "An account with this email already exists.",
      });
    }

    console.error("Registration failed:", error);

    return res.status(500).json({
      message: "Could not create account.",
    });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({
        message: "Email and password are required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const result = await pool.query(
      `SELECT id, full_name, email, password_hash, role, status, email_verified_at
       FROM users
       WHERE email = $1`,
      [cleanEmail],
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        message: "This account is not active.",
      });
    }

    if (!user.email_verified_at) {
      return res.status(403).json({
        message: "Please verify your email address before logging in.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    await new Promise<void>((resolve, reject) => {
      req.session.regenerate((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    req.session.userId = user.id;

    await new Promise<void>((resolve, reject) => {
      req.session.save((error) => {
        if (error) reject(error);
        else resolve();
      });
    });

    return res.json({
      message: "Login successful.",
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login failed:", error);

    return res.status(500).json({
      message: "Could not log in, try again later.",
    });
  }
});

// REQUEST PASSWORD RESET CODE
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email address is required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!validEmail(cleanEmail)) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    const userResult = await pool.query(
      `SELECT id, full_name, email
       FROM users
       WHERE email = $1 AND status = 'active'`,
      [cleanEmail],
    );

    const user = userResult.rows[0];

    if (user) {
      try {
        const result = await issueCode({
          userId: user.id,
          fullName: user.full_name,
          email: user.email,
          purpose: "password_reset",
        });

        if (result === "failed") {
          console.error("Password reset email could not be delivered.");
        }
      } catch (emailError) {
        console.error("Password reset email failed:", emailError);
      }
    }

    return res.json({
      message: passwordResetGenericMessage,
    });
  } catch (error) {
    console.error("Password reset request failed:", error);

    return res.status(500).json({
      message: "Could not process your request. Please try again later.",
    });
  }
});

// RESET PASSWORD USING EMAIL AND CODE
router.post("/reset-password", async (req, res) => {
  const { email, code, password } = req.body ?? {};

  if (typeof email !== "string" || !validEmail(email.trim().toLowerCase())) {
    return res.status(400).json({
      message: "Enter a valid email address.",
    });
  }

  if (!validCode(code)) {
    return res.status(400).json({
      message: "Enter a valid 8-digit password reset code.",
    });
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 200
  ) {
    return res.status(400).json({
      message: "Password must be between 8 and 200 characters.",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const cleanEmail = email.trim().toLowerCase();

    const tokenResult = await client.query(
      `SELECT t.id, t.user_id, t.token_hash, t.failed_attempts
       FROM password_reset_tokens t
       INNER JOIN users u ON u.id = t.user_id
       WHERE u.email = $1
         AND u.status = 'active'
         AND t.used_at IS NULL
         AND t.expires_at > NOW()
       ORDER BY t.created_at DESC
       LIMIT 1
       FOR UPDATE OF t`,
      [cleanEmail],
    );

    const resetCode = tokenResult.rows[0];

    if (!resetCode) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message:
          "Invalid, expired, or unavailable reset code. Please request a new one.",
      });
    }

    if (resetCode.failed_attempts >= MAX_CODE_ATTEMPTS) {
      await client.query(
        `UPDATE password_reset_tokens
         SET used_at = NOW()
         WHERE id = $1`,
        [resetCode.id],
      );

      await client.query("COMMIT");

      return res.status(400).json({
        message:
          "Too many incorrect attempts. Please request a new reset code.",
      });
    }

    if (hashCode(code) !== resetCode.token_hash) {
      const nextAttempts = resetCode.failed_attempts + 1;

      await client.query(
        `UPDATE password_reset_tokens
         SET failed_attempts = $1,
             used_at = CASE WHEN $1 >= $2 THEN NOW() ELSE used_at END
         WHERE id = $3`,
        [nextAttempts, MAX_CODE_ATTEMPTS, resetCode.id],
      );

      await client.query("COMMIT");

      return res.status(400).json({
        message:
          nextAttempts >= MAX_CODE_ATTEMPTS
            ? "Too many incorrect attempts. Please request a new reset code."
            : `Incorrect reset code. ${MAX_CODE_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await client.query(
      `UPDATE users
       SET password_hash = $1
       WHERE id = $2`,
      [passwordHash, resetCode.user_id],
    );

    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [resetCode.user_id],
    );

    await client.query("COMMIT");

    return res.json({
      message: "Your password has been reset successfully. You can now log in.",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    console.error("Password reset failed:", error);

    return res.status(500).json({
      message: "Could not reset your password. Please try again.",
    });
  } finally {
    client?.release();
  }
});

// VERIFY EMAIL USING EMAIL AND CODE
router.post("/verify-email", async (req, res) => {
  const { email, code } = req.body ?? {};

  if (typeof email !== "string" || !validEmail(email.trim().toLowerCase())) {
    return res.status(400).json({
      message: "Enter a valid email address.",
    });
  }

  if (!validCode(code)) {
    return res.status(400).json({
      message: "Enter a valid 8-digit verification code.",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const cleanEmail = email.trim().toLowerCase();

    const userResult = await client.query(
      `SELECT id, email_verified_at
       FROM users
       WHERE email = $1 AND status = 'active'
       FOR UPDATE`,
      [cleanEmail],
    );

    const user = userResult.rows[0];

    if (!user) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Invalid, expired, or unavailable verification code.",
      });
    }

    if (user.email_verified_at) {
      await client.query("COMMIT");

      return res.json({
        message:
          "Your email address has already been verified. You can log in.",
      });
    }

    const tokenResult = await client.query(
      `SELECT id, token_hash, failed_attempts
       FROM email_verification_tokens
       WHERE user_id = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [user.id],
    );

    const verificationCode = tokenResult.rows[0];

    if (!verificationCode) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message:
          "Invalid, expired, or unavailable verification code. Please request a new one.",
      });
    }

    if (verificationCode.failed_attempts >= MAX_CODE_ATTEMPTS) {
      await client.query(
        `UPDATE email_verification_tokens
         SET used_at = NOW()
         WHERE id = $1`,
        [verificationCode.id],
      );

      await client.query("COMMIT");

      return res.status(400).json({
        message:
          "Too many incorrect attempts. Please request a new verification code.",
      });
    }

    if (hashCode(code) !== verificationCode.token_hash) {
      const nextAttempts = verificationCode.failed_attempts + 1;

      await client.query(
        `UPDATE email_verification_tokens
         SET failed_attempts = $1,
             used_at = CASE WHEN $1 >= $2 THEN NOW() ELSE used_at END
         WHERE id = $3`,
        [nextAttempts, MAX_CODE_ATTEMPTS, verificationCode.id],
      );

      await client.query("COMMIT");

      return res.status(400).json({
        message:
          nextAttempts >= MAX_CODE_ATTEMPTS
            ? "Too many incorrect attempts. Please request a new verification code."
            : `Incorrect verification code. ${MAX_CODE_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      });
    }

    await client.query(
      `UPDATE users
       SET email_verified_at = NOW()
       WHERE id = $1`,
      [user.id],
    );

    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [user.id],
    );

    await client.query("COMMIT");

    return res.json({
      message:
        "Your email address has been verified successfully. You can now log in.",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    console.error("Email verification failed:", error);

    return res.status(500).json({
      message: "Could not verify your email address. Please try again.",
    });
  } finally {
    client?.release();
  }
});

// RESEND VERIFICATION CODE
router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email address is required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!validEmail(cleanEmail)) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    const result = await pool.query(
      `SELECT id, full_name, email, email_verified_at
       FROM users
       WHERE email = $1 AND status = 'active'`,
      [cleanEmail],
    );

    const user = result.rows[0];

    if (!user || user.email_verified_at) {
      return res.json({
        message: verificationGenericMessage,
      });
    }

    try {
      const codeResult = await issueCode({
        userId: user.id,
        fullName: user.full_name,
        email: user.email,
        purpose: "verification",
      });

      if (codeResult === "failed") {
        console.error("Could not deliver verification code.");
      }
    } catch (emailError) {
      console.error("Resend verification code failed:", emailError);
    }

    return res.json({
      message: verificationGenericMessage,
    });
  } catch (error) {
    console.error("Resend verification request failed:", error);

    return res.status(500).json({
      message: "Could not process your request. Please try again later.",
    });
  }
});

// CHECK SESSION
router.get("/me", async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({
        message: "You are not logged in.",
      });
    }

    const result = await pool.query(
      `SELECT id, full_name, email, role, status, created_at
       FROM users WHERE id = $1`,
      [req.session.userId],
    );

    const user = result.rows[0];

    if (!user || user.status !== "active") {
      await new Promise<void>((resolve) => {
        req.session.destroy(() => resolve());
      });

      res.clearCookie("payment_app.sid", { path: "/" });

      return res.status(401).json({
        message: "Your session is no longer valid.",
      });
    }

    return res.json({
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Session check failed:", error);

    return res.status(500).json({
      message: "Could not check your session.",
    });
  }
});

// LOGOUT
router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error("Logout failed:", error);

      return res.status(500).json({
        message: "Could not log you out, try again.",
      });
    }

    res.clearCookie("payment_app.sid", { path: "/" });

    return res.json({
      message: "Logout successful.",
    });
  });
});

export default router;
