import { Router } from "express";
import { getWalletByUserId } from "../services/walletService.js";
import { pool } from "../db.js";

const router = Router();

// Get the authenticated user's wallet.
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const wallet = await getWalletByUserId(userId);

    if (!wallet) {
      return res.status(404).json({
        message: "Wallet not found.",
      });
    }

    return res.status(200).json({ wallet });
  } catch (error) {
    next(error);
  }
});

// Get the authenticated user's transaction history.
router.get("/transactions", async (req, res, next) => {
  try {
    const userId = req.session.userId;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const result = await pool.query(
      `SELECT
          t.id,
          t.reference,
          t.transaction_type,
          t.status,
          t.amount_kobo,
          t.description,
          t.created_at,
          CASE
            WHEN destination_wallet.user_id = $1 THEN 'credit'
            ELSE 'debit'
          END AS direction,
          CASE
            WHEN t.transaction_type = 'funding' THEN 'PayFlow Test Funding'
            WHEN destination_wallet.user_id = $1 THEN sender.full_name
            ELSE recipient.full_name
          END AS counterparty_name,
          CASE
            WHEN t.transaction_type = 'funding' THEN NULL
            WHEN destination_wallet.user_id = $1 THEN sender.email
            ELSE recipient.email
          END AS counterparty_email
       FROM ledger_transactions t
       LEFT JOIN wallets source_wallet
          ON source_wallet.id = t.source_wallet_id
       LEFT JOIN wallets destination_wallet
          ON destination_wallet.id = t.destination_wallet_id
       LEFT JOIN users sender
          ON sender.id = source_wallet.user_id
       LEFT JOIN users recipient
          ON recipient.id = destination_wallet.user_id
       WHERE source_wallet.user_id = $1
          OR destination_wallet.user_id = $1
       ORDER BY t.created_at DESC
       LIMIT 50`,
      [userId],
    );

    const transactions = result.rows.map((row) => ({
      id: row.id,
      reference: row.reference,
      type: row.transaction_type,
      status: row.status,
      amountKobo: row.amount_kobo,
      description: row.description,
      direction: row.direction,
      counterpartyName: row.counterparty_name,
      counterpartyEmail: row.counterparty_email,
      createdAt: row.created_at,
    }));

    return res.status(200).json({ transactions });
  } catch (error) {
    next(error);
  }
});

export default router;
