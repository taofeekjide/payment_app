import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { pool } from "../db.js";
import { fundWallet } from "../services/fundingService.js";
import { TransferError } from "../services/transferService.js";

const router = Router();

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

// Admin dashboard overview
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
  try {
    const { id } = req.params;
    const { status } = req.body ?? {};
    const adminUserId = req.session.userId;

    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({
        message: "Invalid user ID.",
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

    const result = await pool.query(
      `UPDATE users
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND role = 'customer'
       RETURNING
         id,
         full_name AS "fullName",
         email,
         role,
         status,
         updated_at AS "updatedAt"`,
      [status, id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Customer not found.",
      });
    }

    return res.json({
      message:
        status === "suspended"
          ? "Customer account suspended successfully."
          : "Customer account reactivated successfully.",
      user: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
});

export default router;
