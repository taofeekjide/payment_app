import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { pool } from "../db.js";
import { fundWallet } from "../services/fundingService.js";
import { TransferError } from "../services/transferService.js";
import { createAuditLog } from "../services/auditLogService.js";
import { createNotification } from "../services/notificationService.js";
import { sendEmail } from "../services/emailService.js";

const router = Router();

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

async function sendWalletStatusEmail(input: {
  recipientName: string;
  recipientEmail: string;
  walletId: string;
  status: "frozen" | "active";
}) {
  const isFrozen = input.status === "frozen";
  const name = escapeHtml(input.recipientName);
  const walletId = escapeHtml(input.walletId);

  const subject = isFrozen
    ? "PayFlow - Your wallet has been frozen"
    : "PayFlow - Your wallet has been reactivated";

  const heading = isFrozen
    ? "Wallet temporarily frozen"
    : "Wallet successfully reactivated";

  const message = isFrozen
    ? "Your PayFlow wallet has been frozen by an administrator. You cannot currently send or receive transactions using this wallet."
    : "Your PayFlow wallet has been reactivated. You can now use your wallet to send and receive transactions again.";

  const text = `
Hello ${input.recipientName},

${heading}.

${message}

Wallet ID: ${input.walletId}

If you have questions, please contact support.

PayFlow Team.
`;

  await sendEmail({
    to: input.recipientEmail,
    subject,
    text,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033; background: #f8fafc;">
        <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
          <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
        </div>

        <div style="background: #ffffff; padding: 30px; margin-top: 20px; border-radius: 12px;">
          <h2>${heading}</h2>

          <p>Hello ${name},</p>

          <p>${message}</p>

          <div style="background: ${isFrozen ? "#fff7ed" : "#ecfdf5"}; padding: 18px; border-radius: 10px; margin: 25px 0;">
            <strong>Wallet status:</strong>
            <span style="color: ${isFrozen ? "#c2410c" : "#059669"}; font-weight: bold;">
              ${isFrozen ? "FROZEN" : "ACTIVE"}
            </span>
          </div>

          <p><strong>Wallet ID:</strong></p>
          <p style="font-size: 13px; color: #475569; word-break: break-all;">
            ${walletId}
          </p>

          <p style="margin-top: 25px;">
            If you have questions, please contact support.
          </p>

          <p>PayFlow Team.</p>
        </div>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 20px;">
          This is an automated notification from PayFlow.
        </p>
      </div>
    `,
  });
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const adminUserId = req.session.userId;

    if (!adminUserId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const result = await pool.query(
      `SELECT role, status FROM users WHERE id = $1 LIMIT 1`,
      [adminUserId],
    );

    const admin = result.rows[0];

    if (!admin || admin.role !== "admin" || admin.status !== "active") {
      return res.status(403).json({
        message: "Administrator access required.",
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}

router.post("/fund-wallet", async (req, res, next) => {
  try {
    const adminUserId = req.session.userId;

    if (!adminUserId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const adminResult = await pool.query(
      `SELECT role, status FROM users WHERE id = $1 LIMIT 1`,
      [adminUserId],
    );

    const admin = adminResult.rows[0];

    if (!admin || admin.role !== "admin" || admin.status !== "active") {
      return res.status(403).json({
        message: "Administrator access required.",
      });
    }

    const { recipientEmail, amountKobo } = req.body ?? {};
    const idempotencyKey = req.get("Idempotency-Key");

    if (
      typeof recipientEmail !== "string" ||
      typeof amountKobo !== "string" ||
      typeof idempotencyKey !== "string"
    ) {
      return res.status(400).json({
        message: "Recipient email, amount, and request key are required.",
      });
    }

    const result = await fundWallet({
      adminUserId,
      recipientEmail,
      amountKobo,
      idempotencyKey,
      ipAddress: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });

    return res.status(result.reused ? 200 : 201).json({
      message: result.reused
        ? "Funding was already processed."
        : "Wallet funded successfully.",
      funding: result,
    });
  } catch (error) {
    if (error instanceof TransferError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    next(error);
  }
});

router.use(requireAdmin);

// GET /api/admin/audit-logs
router.get("/audit-logs", async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const offset = (page - 1) * limit;

    const search = String(req.query.search ?? "").trim();
    const action = String(req.query.action ?? "").trim();
    const targetType = String(req.query.targetType ?? "").trim();

    const conditions: string[] = [];
    const values: unknown[] = [];

    if (search) {
      values.push(`%${search}%`);
      const index = values.length;

      conditions.push(`
        (
          admin.full_name ILIKE $${index}
          OR admin.email ILIKE $${index}
          OR al.action ILIKE $${index}
          OR al.target_type ILIKE $${index}
          OR al.target_id::text ILIKE $${index}
        )
      `);
    }

    if (action) {
      values.push(action);
      conditions.push(`al.action = $${values.length}`);
    }

    if (targetType) {
      values.push(targetType);
      conditions.push(`al.target_type = $${values.length}`);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const countResult = await pool.query(
      `
        SELECT COUNT(*)::int AS total
        FROM admin_audit_logs al
        JOIN users admin ON admin.id = al.admin_user_id
        ${whereClause}
      `,
      values,
    );

    const total = countResult.rows[0].total;

    const logsResult = await pool.query(
      `
        SELECT
          al.id,
          al.action,
          al.target_type,
          al.target_id,
          al.details,
          al.ip_address,
          al.user_agent,
          al.created_at,
          admin.id AS admin_id,
          admin.full_name AS admin_name,
          admin.email AS admin_email
        FROM admin_audit_logs al
        JOIN users admin ON admin.id = al.admin_user_id
        ${whereClause}
        ORDER BY al.created_at DESC
        LIMIT $${values.length + 1}
        OFFSET $${values.length + 2}
      `,
      [...values, limit, offset],
    );

    return res.json({
      logs: logsResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/wallets", async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
    const offset = (page - 1) * limit;

    const search = String(req.query.search ?? "").trim();
    const status = String(req.query.status ?? "").trim();

    const conditions: string[] = ["u.role = 'customer'"];
    const values: unknown[] = [];

    if (search) {
      values.push(`%${search}%`);
      const index = values.length;

      conditions.push(`
        (
          u.full_name ILIKE $${index}
          OR u.email ILIKE $${index}
          OR w.id::text ILIKE $${index}
        )
      `);
    }

    if (["active", "frozen", "closed"].includes(status)) {
      values.push(status);
      conditions.push(`w.status = $${values.length}`);
    }

    const whereClause = conditions.join(" AND ");

    const countResult = await pool.query(
      `
        SELECT COUNT(*)::int AS total
        FROM wallets w
        JOIN users u ON u.id = w.user_id
        WHERE ${whereClause}
      `,
      values,
    );

    const total = countResult.rows[0].total;

    const walletResult = await pool.query(
      `
        SELECT
          w.id,
          w.user_id,
          w.balance_kobo::text AS balance_kobo,
          w.currency,
          w.status,
          w.created_at,
          u.full_name,
          u.email
        FROM wallets w
        JOIN users u ON u.id = w.user_id
        WHERE ${whereClause}
        ORDER BY w.created_at DESC
        LIMIT $${values.length + 1}
        OFFSET $${values.length + 2}
      `,
      [...values, limit, offset],
    );

    return res.json({
      wallets: walletResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/wallets/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid wallet ID." });
    }

    const walletResult = await pool.query(
      `
        SELECT
          w.id,
          w.user_id,
          w.balance_kobo::text AS balance_kobo,
          w.currency,
          w.status,
          w.created_at,
          u.full_name,
          u.email,
          u.role,
          u.status AS user_status,
          u.created_at AS user_created_at
        FROM wallets w
        JOIN users u ON u.id = w.user_id
        WHERE w.id = $1
          AND u.role = 'customer'
      `,
      [id],
    );

    if (walletResult.rows.length === 0) {
      return res.status(404).json({ message: "Wallet not found." });
    }

    const transactionsResult = await pool.query(
      `
        SELECT
          lt.id,
          lt.reference,
          lt.transaction_type,
          lt.status,
          lt.amount_kobo::text AS amount_kobo,
          lt.description,
          lt.created_at,
          CASE
            WHEN lt.source_wallet_id = $1 THEN 'debit'
            WHEN lt.destination_wallet_id = $1 THEN 'credit'
            ELSE 'other'
          END AS wallet_direction,
          CASE
            WHEN lt.source_wallet_id = $1 THEN recipient.full_name
            WHEN lt.destination_wallet_id = $1 THEN sender.full_name
            ELSE NULL
          END AS other_party
        FROM ledger_transactions lt
        LEFT JOIN wallets source_wallet
          ON source_wallet.id = lt.source_wallet_id
        LEFT JOIN users sender
          ON sender.id = source_wallet.user_id
        LEFT JOIN wallets destination_wallet
          ON destination_wallet.id = lt.destination_wallet_id
        LEFT JOIN users recipient
          ON recipient.id = destination_wallet.user_id
        WHERE
          lt.source_wallet_id = $1
          OR lt.destination_wallet_id = $1
        ORDER BY lt.created_at DESC
        LIMIT 50
      `,
      [id],
    );

    return res.json({
      wallet: walletResult.rows[0],
      transactions: transactionsResult.rows,
    });
  } catch (error) {
    return next(error);
  }
});

router.patch("/wallets/:id/status", async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body;

  const adminUserId = req.session.userId;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ message: "Invalid wallet ID." });
  }

  if (!["active", "frozen"].includes(status)) {
    return res.status(400).json({
      message: "Wallet status must be either active or frozen.",
    });
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const walletResult = await client.query(
      `
        SELECT w.id, w.user_id, 
        w.status, u.role, u.full_name, u.email 
        FROM wallets w 
        JOIN users u ON u.id = w.user_id 
        WHERE w.id = $1 
        FOR UPDATE OF w
      `,
      [id],
    );

    if (
      walletResult.rows.length === 0 ||
      walletResult.rows[0].role !== "customer"
    ) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Customer wallet not found." });
    }

    const wallet = walletResult.rows[0];
    const currentStatus = wallet.status;

    if (currentStatus === "closed") {
      await client.query("ROLLBACK");
      return res.status(400).json({
        message: "Closed wallets cannot be modified.",
      });
    }

    const updateResult = await client.query(
      `
        UPDATE wallets
        SET status = $1
        WHERE id = $2
        RETURNING id, status, balance_kobo::text AS balance_kobo, currency
      `,
      [status, id],
    );

    await createAuditLog(client, {
      adminUserId: adminUserId!,
      action: status === "frozen" ? "wallet.frozen" : "wallet.unfrozen",
      targetType: "wallet",
      targetId: id,
      details: {
        previousStatus: currentStatus,
        newStatus: status,
        balanceKobo: updateResult.rows[0].balance_kobo,
        currency: updateResult.rows[0].currency,
      },
      ipAddress: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });

    // Notify the customer when the wallet status changes.
    if (currentStatus !== status) {
      const isFrozen = status === "frozen";

      await createNotification(client, {
        userId: wallet.user_id,
        actorUserId: adminUserId!,
        type: isFrozen ? "wallet.frozen" : "wallet.reactivated",
        title: isFrozen ? "Wallet frozen" : "Wallet reactivated",
        message: isFrozen
          ? "Your wallet has been frozen by an administrator. You cannot currently make transactions."
          : "Your wallet has been reactivated. You can now make transactions again.",
        data: {
          walletId: wallet.id,
          previousStatus: currentStatus,
          newStatus: status,
        },
      });
    }

    await client.query("COMMIT");

    // Send email  when the wallet status changes.
    if (currentStatus !== status) {
      try {
        await sendWalletStatusEmail({
          recipientName: wallet.full_name,
          recipientEmail: wallet.email,
          walletId: wallet.id,
          status: status as "frozen" | "active",
        });
      } catch (emailError) {
        console.error("Wallet status email failed:", emailError);
      }
    }

    return res.json({
      message:
        status === "frozen"
          ? "Wallet frozen successfully."
          : "Wallet reactivated successfully.",
      wallet: updateResult.rows[0],
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    return next(error);
  } finally {
    client?.release();
  }
});

router.get("/transactions", async (req, res, next) => {
  try {
    const pageValue = Number(req.query.page);
    const limitValue = Number(req.query.limit);

    const page = Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1;

    const limit =
      Number.isInteger(limitValue) && limitValue > 0
        ? Math.min(limitValue, 50)
        : 10;

    const offset = (page - 1) * limit;

    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const type = typeof req.query.type === "string" ? req.query.type : "";

    const status = typeof req.query.status === "string" ? req.query.status : "";

    const from = typeof req.query.from === "string" ? req.query.from : "";

    const to = typeof req.query.to === "string" ? req.query.to : "";

    const allowedTypes = ["transfer", "funding", "withdrawal", "reversal"];

    const allowedStatuses = ["posted", "reversed"];

    const isValidDate = (value: string) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

    if (type && !allowedTypes.includes(type)) {
      return res.status(400).json({
        message: "Invalid transaction type.",
      });
    }

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid transaction status.",
      });
    }

    if ((from && !isValidDate(from)) || (to && !isValidDate(to))) {
      return res.status(400).json({
        message: "Invalid date filter. Use YYYY-MM-DD.",
      });
    }

    if (from && to && from > to) {
      return res.status(400).json({
        message: "Start date cannot be after end date.",
      });
    }

    const conditions: string[] = [];
    const values: unknown[] = [];

    const addCondition = (sql: string, value: unknown) => {
      values.push(value);
      conditions.push(sql.replace("?", `$${values.length}`));
    };

    if (search) {
      addCondition(
        `(
          lt.reference ILIKE ?
          OR initiator.full_name ILIKE ?
          OR initiator.email ILIKE ?
          OR sender.full_name ILIKE ?
          OR sender.email ILIKE ?
          OR recipient.full_name ILIKE ?
          OR recipient.email ILIKE ?
        )`,
        `%${search}%`,
      );

      const searchParam = values.length;
      conditions[conditions.length - 1] = `(
        lt.reference ILIKE $${searchParam}
        OR initiator.full_name ILIKE $${searchParam}
        OR initiator.email ILIKE $${searchParam}
        OR sender.full_name ILIKE $${searchParam}
        OR sender.email ILIKE $${searchParam}
        OR recipient.full_name ILIKE $${searchParam}
        OR recipient.email ILIKE $${searchParam}
      )`;
    }

    if (type) {
      addCondition("lt.transaction_type = ?", type);
    }

    if (status) {
      addCondition("lt.status = ?", status);
    }

    if (from) {
      addCondition("lt.created_at >= ?::date", from);
    }

    if (to) {
      addCondition("lt.created_at < (?::date + INTERVAL '1 day')", to);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const joins = `
      FROM ledger_transactions lt
      LEFT JOIN users initiator
        ON initiator.id = lt.initiated_by_user_id
      LEFT JOIN wallets source_wallet
        ON source_wallet.id = lt.source_wallet_id
      LEFT JOIN users sender
        ON sender.id = source_wallet.user_id
      LEFT JOIN wallets destination_wallet
        ON destination_wallet.id = lt.destination_wallet_id
      LEFT JOIN users recipient
        ON recipient.id = destination_wallet.user_id
    `;

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total ${joins} ${whereClause}`,
      values,
    );

    const listValues = [...values, limit, offset];

    const transactionsResult = await pool.query(
      `
        SELECT
          lt.id,
          lt.reference,
          lt.transaction_type,
          lt.status,
          lt.amount_kobo::text AS amount_kobo,
          lt.description,
          lt.created_at,
          initiator.full_name AS initiated_by,
          initiator.email AS initiator_email,
          sender.full_name AS sender_name,
          sender.email AS sender_email,
          recipient.full_name AS recipient_name,
          recipient.email AS recipient_email
        ${joins}
        ${whereClause}
        ORDER BY lt.created_at DESC
        LIMIT $${listValues.length - 1}
        OFFSET $${listValues.length}
      `,
      listValues,
    );

    const total = countResult.rows[0].total;

    return res.json({
      transactions: transactionsResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get("/transactions/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        message: "Invalid transaction ID.",
      });
    }

    const transactionResult = await pool.query(
      `
        SELECT
          lt.id,
          lt.reference,
          lt.transaction_type,
          lt.status,
          lt.amount_kobo::text AS amount_kobo,
          lt.description,
          lt.created_at,
          lt.initiated_by_user_id,
          initiator.full_name AS initiated_by,
          initiator.email AS initiator_email,
          sender.full_name AS sender_name,
          sender.email AS sender_email,
          recipient.full_name AS recipient_name,
          recipient.email AS recipient_email
        FROM ledger_transactions lt
        LEFT JOIN users initiator
          ON initiator.id = lt.initiated_by_user_id
        LEFT JOIN wallets source_wallet
          ON source_wallet.id = lt.source_wallet_id
        LEFT JOIN users sender
          ON sender.id = source_wallet.user_id
        LEFT JOIN wallets destination_wallet
          ON destination_wallet.id = lt.destination_wallet_id
        LEFT JOIN users recipient
          ON recipient.id = destination_wallet.user_id
        WHERE lt.id = $1
      `,
      [id],
    );

    if (transactionResult.rows.length === 0) {
      return res.status(404).json({
        message: "Transaction not found.",
      });
    }

    const entriesResult = await pool.query(
      `
        SELECT
          le.id,
          le.entry_type,
          le.amount_kobo::text AS amount_kobo,
          le.created_at,
          la.account_type,
          la.currency,
          account_user.full_name AS account_owner
        FROM ledger_entries le
        JOIN ledger_accounts la
          ON la.id = le.ledger_account_id
        LEFT JOIN users account_user
          ON account_user.id = la.user_id
        WHERE le.transaction_id = $1
        ORDER BY le.created_at ASC, le.id ASC
      `,
      [id],
    );

    return res.json({
      transaction: transactionResult.rows[0],
      entries: entriesResult.rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/overview", async (req, res, next) => {
  try {
    const [
      userStatsResult,
      walletStatsResult,
      transferStatsResult,
      registrationStatsResult,
      recentTransactionsResult,
    ] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total_users,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_users,
          COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended_users
        FROM users
        WHERE role = 'customer'
      `),

      pool.query(`
        SELECT
          COUNT(*)::int AS total_wallets,
          COALESCE(SUM(balance_kobo), 0)::text AS total_balance_kobo
        FROM wallets
      `),

      pool.query(`
        SELECT
          COUNT(*)::int AS total_transfers,
          COALESCE(SUM(amount_kobo), 0)::text AS total_transfer_volume_kobo
        FROM ledger_transactions
        WHERE transaction_type = 'transfer'
          AND status = 'posted'
      `),

      pool.query(`
        SELECT
          TO_CHAR(month_start, 'Mon YYYY') AS month,
          COUNT(u.id)::int AS registrations
        FROM generate_series(
          date_trunc('month', CURRENT_DATE) - INTERVAL '5 months',
          date_trunc('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS months(month_start)
        LEFT JOIN users u
          ON u.created_at >= month_start
          AND u.created_at < month_start + INTERVAL '1 month'
          AND u.role = 'customer'
        GROUP BY month_start
        ORDER BY month_start
      `),

      pool.query(`
        SELECT
          lt.id,
          lt.reference,
          lt.transaction_type,
          lt.status,
          lt.amount_kobo::text AS amount_kobo,
          lt.created_at,
          u.full_name AS initiated_by
        FROM ledger_transactions lt
        LEFT JOIN users u ON u.id = lt.initiated_by_user_id
        ORDER BY lt.created_at DESC
        LIMIT 8
      `),
    ]);

    return res.json({
      overview: {
        ...userStatsResult.rows[0],
        ...walletStatsResult.rows[0],
        ...transferStatsResult.rows[0],
      },
      registrations: registrationStatsResult.rows,
      recentTransactions: recentTransactionsResult.rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/reports", async (req, res, next) => {
  try {
    const [
      transactionStatsResult,
      transactionBreakdownResult,
      dailyTransactionsResult,
      userStatsResult,
      walletStatsResult,
      dailyRegistrationsResult,
    ] = await Promise.all([
      // Overall transaction statistics
      pool.query(`
        SELECT
          COUNT(*)::int AS total_transactions,
          COUNT(*) FILTER (WHERE status = 'posted')::int AS successful_transactions,
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_transactions,
          COUNT(*) FILTER (
            WHERE status IN ('failed', 'reversed')
          )::int AS unsuccessful_transactions,
          COALESCE(
            SUM(amount_kobo) FILTER (WHERE status = 'posted'),
            0
          )::text AS total_transaction_volume_kobo
        FROM ledger_transactions
      `),

      // transaction type and status
      pool.query(`
        SELECT
          transaction_type,
          status,
          COUNT(*)::int AS transaction_count,
          COALESCE(SUM(amount_kobo), 0)::text AS volume_kobo
        FROM ledger_transactions
        GROUP BY transaction_type, status
        ORDER BY transaction_type, status
      `),

      // Daily transactions since the last 30 days
      pool.query(`
        SELECT
          TO_CHAR(days.day, 'YYYY-MM-DD') AS date,
          COUNT(lt.id)::int AS transaction_count,
          COALESCE(
            SUM(lt.amount_kobo) FILTER (WHERE lt.status = 'posted'),
            0
          )::text AS volume_kobo
        FROM generate_series(
          CURRENT_DATE - INTERVAL '29 days',
          CURRENT_DATE,
          INTERVAL '1 day'
        ) AS days(day)
        LEFT JOIN ledger_transactions lt
          ON lt.created_at >= days.day
          AND lt.created_at < days.day + INTERVAL '1 day'
        GROUP BY days.day
        ORDER BY days.day
      `),

      // Customers or users statistics
      pool.query(`
        SELECT
          COUNT(*)::int AS total_customers,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_customers,
          COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended_customers
        FROM users
        WHERE role = 'customer'
      `),

      // Wallet statistics
      pool.query(`
        SELECT
          COUNT(*)::int AS total_wallets,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_wallets,
          COUNT(*) FILTER (WHERE status = 'frozen')::int AS frozen_wallets,
          COUNT(*) FILTER (WHERE status = 'closed')::int AS closed_wallets,
          COALESCE(SUM(balance_kobo), 0)::text AS total_wallet_balance_kobo
        FROM wallets
      `),

      // Daily customers or users registrations since the last 30 days
      pool.query(`
        SELECT
          TO_CHAR(days.day, 'YYYY-MM-DD') AS date,
          COUNT(u.id)::int AS registrations
        FROM generate_series(
          CURRENT_DATE - INTERVAL '29 days',
          CURRENT_DATE,
          INTERVAL '1 day'
        ) AS days(day)
        LEFT JOIN users u
          ON u.created_at >= days.day
          AND u.created_at < days.day + INTERVAL '1 day'
          AND u.role = 'customer'
        GROUP BY days.day
        ORDER BY days.day
      `),
    ]);

    return res.json({
      reports: {
        transactions: transactionStatsResult.rows[0],
        transactionBreakdown: transactionBreakdownResult.rows,
        dailyTransactions: dailyTransactionsResult.rows,
        customers: userStatsResult.rows[0],
        wallets: walletStatsResult.rows[0],
        dailyRegistrations: dailyRegistrationsResult.rows,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get("/users", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const offset = (page - 1) * limit;
    const search =
      typeof req.query.search === "string"
        ? req.query.search.trim().slice(0, 100)
        : "";

    const values: (string | number)[] = [];
    let searchCondition = "";

    if (search) {
      values.push(`%${search}%`);
      searchCondition = `WHERE u.full_name ILIKE $1 OR u.email ILIKE $1`;
    }

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM users u
       ${searchCondition}`,
      values,
    );

    const total = countResult.rows[0].total;

    const listValues = [...values, limit, offset];
    const limitPosition = values.length + 1;
    const offsetPosition = values.length + 2;

    const usersResult = await pool.query(
      `SELECT
         u.id,
         u.full_name AS "fullName",
         u.email,
         u.role,
         u.status,
         u.created_at AS "createdAt",
         COALESCE(w.balance_kobo, 0)::text AS "balanceKobo",
         COALESCE(w.currency, 'NGN') AS currency
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       ${searchCondition}
       ORDER BY u.created_at DESC
       LIMIT $${limitPosition}
       OFFSET $${offsetPosition}`,
      listValues,
    );

    return res.json({
      users: usersResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get("/users/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    const result = await pool.query(
      `SELECT
         u.id,
         u.full_name AS "fullName",
         u.email,
         u.role,
         u.status,
         u.created_at AS "createdAt",
         u.updated_at AS "updatedAt",
         COALESCE(w.id::text, '') AS "walletId",
         COALESCE(w.balance_kobo, 0)::text AS "balanceKobo",
         COALESCE(w.currency, 'NGN') AS currency,
         w.status AS "walletStatus"
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "User not found.",
      });
    }

    return res.json({
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/users/:id/status", async (req, res, next) => {
  let client;

  try {
    const { id } = req.params;
    const { status } = req.body ?? {};
    const adminUserId = req.session.userId;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({
        message: "Invalid user ID.",
      });
    }

    if (!adminUserId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    if (id === adminUserId) {
      return res.status(400).json({
        message: "You cannot change your own account status.",
      });
    }

    if (status !== "active" && status !== "suspended") {
      return res.status(400).json({
        message: "Status must be active or suspended.",
      });
    }

    client = await pool.connect();
    await client.query("BEGIN");

    const currentResult = await client.query(
      `
        SELECT id, full_name, email, status
        FROM users
        WHERE id = $1
          AND role = 'customer'
        FOR UPDATE
      `,
      [id],
    );

    if (currentResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Customer not found.",
      });
    }

    const currentUser = currentResult.rows[0];

    if (currentUser.status === status) {
      await client.query("COMMIT");

      return res.json({
        message: `Customer account is already ${status}.`,
        user: {
          id: currentUser.id,
          fullName: currentUser.full_name,
          email: currentUser.email,
          status: currentUser.status,
        },
      });
    }

    const result = await client.query(
      `
        UPDATE users
        SET status = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING
          id,
          full_name AS "fullName",
          email,
          role,
          status,
          updated_at AS "updatedAt"
      `,
      [status, id],
    );

    await createAuditLog(client, {
      adminUserId,
      action:
        status === "suspended" ? "customer.suspended" : "customer.reactivated",
      targetType: "customer",
      targetId: id,
      details: {
        customerName: currentUser.full_name,
        customerEmail: currentUser.email,
        previousStatus: currentUser.status,
        newStatus: status,
      },
      ipAddress: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });

    await client.query("COMMIT");

    return res.json({
      message:
        status === "suspended"
          ? "Customer account suspended successfully."
          : "Customer account reactivated successfully.",
      user: result.rows[0],
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    next(error);
  } finally {
    client?.release();
  }
});

export default router;
