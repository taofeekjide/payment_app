import { Router } from "express";
import { pool } from "../db.js";
import { fundWallet } from "../services/fundingService.js";
import { TransferError } from "../services/transferService.js";

const router = Router();

router.post("/fund-wallet", async (req, res, next) => {
  try {
    const adminUserId = req.session.userId;

    if (!adminUserId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    // Verify the role against the database, not the request body.
    const adminResult = await pool.query(
      `SELECT role, status
       FROM users
       WHERE id = $1
       LIMIT 1`,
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

export default router;
