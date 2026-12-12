import { Router } from "express";
import bcrypt from "bcrypt";
import { createHash, randomBytes } from "node:crypto";
import { pool } from "../db.js";
import { sendEmail } from "../services/emailService.js";

const router = Router();

function hashVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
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

async function sendVerificationEmail(input: {
  userId: string;
  fullName: string;
  email: string;
}): Promise<boolean> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);

  // Invalidate previous unused verification links.
  await pool.query(
    `UPDATE email_verification_tokens
     SET used_at = NOW()
     WHERE user_id = $1 AND used_at IS NULL`,
    [input.userId],
  );

  await pool.query(
    `INSERT INTO email_verification_tokens (
      user_id,
      token_hash,
      expires_at
    )
    VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
    [input.userId, tokenHash],
  );

  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "");

  const verificationUrl = `${frontendUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;

  const safeName = escapeHtml(input.fullName);
  const safeUrl = escapeHtml(verificationUrl);

  const sent = await sendEmail({
    to: input.email,
    subject: "PayFlow - Verify your email address",
    text: `
Hello ${input.fullName},

Welcome to PayFlow!

Please verify your email address by opening this link:

${verificationUrl}

This link expires in 30 minutes and can only be used once.

If you did not create a PayFlow account, you can ignore this email.

PayFlow Team.
    `,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033; background: #f8fafc;">
        <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
          <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
        </div>

        <div style="background: #ffffff; padding: 30px; margin-top: 20px; border-radius: 12px;">
          <h2>Verify your email address</h2>

          <p>Hello ${safeName},</p>

          <p>Welcome to PayFlow! We're glad to have you.</p>

          <p>Please verify your email address to activate your account.</p>

          <div style="text-align: center; margin: 30px 0;">
            <a
              href="${safeUrl}"
              style="background: #059669; color: #ffffff; padding: 14px 25px; text-decoration: none; border-radius: 8px; font-weight: bold;"
            >
              Verify Email Address
            </a>
          </div>

          <p style="color: #64748b;">
            This link expires in 30 minutes and can only be used once.
          </p>

          <p>If you did not create a PayFlow account, you can ignore this email.</p>

          <p>PayFlow Team.</p>
        </div>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 20px;">
          This is an automated notification from PayFlow.
        </p>
      </div>
    `,
  });

  if (!sent) {
    await pool.query(
      `DELETE FROM email_verification_tokens WHERE token_hash = $1`,
      [tokenHash],
    );
  }

  return sent;
}

const RESET_TOKEN_EXPIRY_MINUTES = 30;

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// To register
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

    if (
      cleanEmail.length > 200 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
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
      emailSent = await sendVerificationEmail({
        userId: newUser.id,
        fullName: newUser.full_name,
        email: newUser.email,
      });
    } catch (emailError) {
      console.error("Verification email failed:", emailError);
    }

    return res.status(201).json({
      message: emailSent
        ? "Account created successfully. Please check your email to verify your account."
        : "Account created, but the verification email could not be sent. Please request another verification email.",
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

// To login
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
        message: "This account is not active",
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

// Request password reset
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email address is required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (
      cleanEmail.length > 200 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    const genericMessage =
      "If an account exists with that email, a password reset link has been sent.";

    const userResult = await pool.query(
      `SELECT id, full_name, email
       FROM users
       WHERE email = $1 AND status = 'active'`,
      [cleanEmail],
    );

    const user = userResult.rows[0];

    // Always return the same response, whether the account exists or not.
    if (!user) {
      return res.json({ message: genericMessage });
    }

    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);

    await pool.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [user.id],
    );

    await pool.query(
      `INSERT INTO password_reset_tokens (
        user_id,
        token_hash,
        expires_at
      )
      VALUES (
        $1,
        $2,
        NOW() + ($3 * INTERVAL '1 minute')
      )`,
      [user.id, tokenHash, RESET_TOKEN_EXPIRY_MINUTES],
    );

    const frontendUrl = (
      process.env.FRONTEND_URL || "http://localhost:5173"
    ).replace(/\/+$/, "");

    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    console.log("PASSWORD RESET URL:", resetUrl);

    const safeName = escapeHtml(user.full_name);
    const safeUrl = escapeHtml(resetUrl);

    const emailSent = await sendEmail({
      to: user.email,
      subject: "PayFlow - Reset your password",
      text: `
Hello ${user.full_name},

We received a request to reset your PayFlow password.

Use the link below to create a new password:

${resetUrl}

This link expires in 30 minutes and can only be used once.

If you did not request this reset, you can ignore this email.

PayFlow Team.
      `,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033; background: #f8fafc;">
          <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
            <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
          </div>

          <div style="background: #ffffff; padding: 30px; margin-top: 20px; border-radius: 12px;">
            <h2>Reset your password</h2>

            <p>Hello ${safeName},</p>

            <p>
              We received a request to reset your PayFlow account password.
            </p>

            <p>
              Click the button below to create a new password.
            </p>

            <div style="text-align: center; margin: 30px 0;">
              <a
                href="${safeUrl}"
                style="background: #059669; color: #ffffff; padding: 14px 25px; text-decoration: none; border-radius: 8px; font-weight: bold;"
              >
                Reset Password
              </a>
            </div>

            <p style="color: #64748b;">
              This link expires in 30 minutes and can only be used once.
            </p>

            <p>
              If you did not request this reset, you can safely ignore this email.
            </p>

            <p>PayFlow Team.</p>
          </div>

          <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 20px;">
            This is an automated notification from PayFlow.
          </p>
        </div>
      `,
    });

    if (!emailSent) {
      await pool.query(
        `DELETE FROM password_reset_tokens WHERE token_hash = $1`,
        [tokenHash],
      );

      console.error("Password reset email could not be delivered.");
    }

    return res.json({ message: genericMessage });
  } catch (error) {
    console.error("Password reset request failed:", error);

    return res.status(500).json({
      message: "Could not process your request. Please try again later.",
    });
  }
});

// Reset password using token
router.post("/reset-password", async (req, res) => {
  const { token, password } = req.body ?? {};

  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({
      message: "Invalid or expired password reset link.",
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

  const tokenHash = hashResetToken(token);
  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const tokenResult = await client.query(
      `
        SELECT id, user_id
        FROM password_reset_tokens
        WHERE token_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        FOR UPDATE
      `,
      [tokenHash],
    );

    const resetToken = tokenResult.rows[0];

    if (!resetToken) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Invalid or expired password reset link.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await client.query(
      `UPDATE users
       SET password_hash = $1
       WHERE id = $2`,
      [passwordHash, resetToken.user_id],
    );

    await client.query(
      `UPDATE password_reset_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [resetToken.user_id],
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

router.post("/verify-email", async (req, res) => {
  const { token } = req.body ?? {};

  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({
      message: "Invalid or expired verification link.",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const tokenHash = hashVerificationToken(token);

    const tokenResult = await client.query(
      `SELECT id, user_id
       FROM email_verification_tokens
       WHERE token_hash = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash],
    );

    const verificationToken = tokenResult.rows[0];

    if (!verificationToken) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Invalid or expired verification link.",
      });
    }

    const userResult = await client.query(
      `UPDATE users
       SET email_verified_at = NOW()
       WHERE id = $1
         AND email_verified_at IS NULL
       RETURNING id`,
      [verificationToken.user_id],
    );

    if (userResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "This email address has already been verified.",
      });
    }

    await client.query(
      `UPDATE email_verification_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [verificationToken.user_id],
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

router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Email address is required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (
      cleanEmail.length > 200 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    const genericMessage =
      "If an unverified account exists with that email, a verification link has been sent.";

    const result = await pool.query(
      `SELECT id, full_name, email, email_verified_at
       FROM users
       WHERE email = $1 AND status = 'active'`,
      [cleanEmail],
    );

    const user = result.rows[0];

    if (!user || user.email_verified_at) {
      return res.json({ message: genericMessage });
    }

    try {
      const sent = await sendVerificationEmail({
        userId: user.id,
        fullName: user.full_name,
        email: user.email,
      });

      if (!sent) {
        console.error("Could not deliver verification email.");
      }
    } catch (emailError) {
      console.error("Resend verification email failed:", emailError);
    }

    return res.json({ message: genericMessage });
  } catch (error) {
    console.error("Resend verification request failed:", error);

    return res.status(500).json({
      message: "Could not process your request. Please try again later.",
    });
  }
});

// To check if logged in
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

// To logout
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
