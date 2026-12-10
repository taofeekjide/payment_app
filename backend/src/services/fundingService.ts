import { randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { TransferError } from "./transferService.js";
import { createAuditLog } from "./auditLogService.js";
import { createNotification } from "./notificationService.js";
import { sendEmail } from "./emailService.js";

type FundingInput = {
  adminUserId: string;
  recipientEmail: string;
  amountKobo: string;
  idempotencyKey: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

function formatNaira(amountKobo: bigint): string {
  const naira = amountKobo / 100n;
  const kobo = (amountKobo % 100n).toString().padStart(2, "0");

  return `₦${naira.toLocaleString("en-NG")}.${kobo}`;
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

async function sendFundingEmail(input: {
  recipientName: string;
  recipientEmail: string;
  amount: bigint;
  reference: string;
  balance: bigint;
}) {
  const name = escapeHtml(input.recipientName);
  const amount = formatNaira(input.amount);
  const balance = formatNaira(input.balance);
  const reference = escapeHtml(input.reference);

  await sendEmail({
    to: input.recipientEmail,
    subject: "PayFlow - Your wallet has been funded",
    text: `Hello ${input.recipientName},

Your PayFlow wallet has been successfully funded.

Amount credited: ${amount}
Updated wallet balance: ${balance}
Transaction reference: ${input.reference}

Thank you for using PayFlow.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033; background: #f8fafc;">
        <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
          <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
        </div>

        <div style="background: #ffffff; padding: 30px; margin-top: 20px; border-radius: 12px;">
          <h2 style="margin-top: 0;">Wallet funded successfully!</h2>

          <p>Hello ${name},</p>

          <p>Your PayFlow wallet has been successfully credited.</p>

          <div style="background: #ecfdf5; padding: 20px; border-radius: 10px; text-align: center; margin: 25px 0;">
            <p style="margin: 0; color: #64748b; font-size: 14px;">Amount credited</p>
            <h1 style="color: #059669; margin: 10px 0;">${amount}</h1>
          </div>

          <p><strong>Updated wallet balance:</strong> ${balance}</p>
          <p><strong>Transaction reference:</strong></p>
          <p style="font-size: 13px; color: #475569; word-break: break-all;">${reference}</p>

          <p style="margin-top: 25px;">Thank you for using PayFlow.</p>
        </div>

        <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 20px;">
          This is an automated transaction notification from PayFlow.
        </p>
      </div>
    `,
  });
}

export async function fundWallet(input: FundingInput) {
  const {
    adminUserId,
    recipientEmail,
    amountKobo,
    idempotencyKey,
    ipAddress = null,
    userAgent = null,
  } = input;

  const email = recipientEmail.trim().toLowerCase();

  if (!email || email.length > 254) {
    throw new TransferError("Enter a valid user email.", 400);
  }

  if (!/^[0-9]+$/.test(amountKobo)) {
    throw new TransferError("Invalid funding amount.", 400);
  }

  const amount = BigInt(amountKobo);

  if (amount <= 0n || amount > 9223372036854775807n) {
    throw new TransferError("Invalid funding amount.", 400);
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    throw new TransferError("Invalid request key.", 400);
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const existing = await client.query(
      `SELECT
          t.id,
          t.reference,
          t.amount_kobo,
          t.status,
          t.created_at,
          u.full_name,
          u.email
       FROM ledger_transactions t
       JOIN wallets w ON w.id = t.destination_wallet_id
       JOIN users u ON u.id = w.user_id
       WHERE t.initiated_by_user_id = $1
         AND t.idempotency_key = $2
         AND t.transaction_type = 'funding'
       LIMIT 1`,
      [adminUserId, idempotencyKey],
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];

      if (
        BigInt(row.amount_kobo) !== amount ||
        row.email.toLowerCase() !== email
      ) {
        throw new TransferError(
          "This request key was already used for different funding.",
          409,
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return {
        id: row.id,
        reference: row.reference,
        amountKobo: row.amount_kobo,
        status: row.status,
        recipient: {
          fullName: row.full_name,
          email: row.email,
        },
        createdAt: row.created_at,
        reused: true,
      };
    }

    const recipientResult = await client.query(
      `SELECT id, full_name, email
       FROM users
       WHERE LOWER(email) = $1
         AND status = 'active'
       LIMIT 1`,
      [email],
    );

    if (recipientResult.rows.length === 0) {
      throw new TransferError("User account not found.", 404);
    }

    const recipient = recipientResult.rows[0];

    const walletResult = await client.query(
      `SELECT id, ledger_account_id, balance_kobo, status
       FROM wallets
       WHERE user_id = $1
       FOR UPDATE`,
      [recipient.id],
    );

    const wallet = walletResult.rows[0];

    if (!wallet) {
      throw new TransferError("User wallet not found.", 404);
    }

    if (wallet.status !== "active") {
      throw new TransferError("This wallet is not active.", 403);
    }

    const platformResult = await client.query(
      `SELECT id
       FROM ledger_accounts
       WHERE account_type = 'platform'
         AND currency = 'NGN'
       LIMIT 1
       FOR UPDATE`,
    );

    if (platformResult.rows.length === 0) {
      throw new Error("Platform NGN ledger account is missing.");
    }

    const platformAccountId = platformResult.rows[0].id;
    const reference = `FND-${randomUUID()}`;

    const transactionResult = await client.query(
      `INSERT INTO ledger_transactions (
          reference,
          transaction_type,
          status,
          initiated_by_user_id,
          description,
          destination_wallet_id,
          amount_kobo,
          idempotency_key
       )
       VALUES ($1, 'funding', 'posted', $2, $3, $4, $5, $6)
       RETURNING id, reference, amount_kobo, status, created_at`,
      [
        reference,
        adminUserId,
        `Test funding for ${recipient.full_name}`,
        wallet.id,
        amount.toString(),
        idempotencyKey,
      ],
    );

    const transaction = transactionResult.rows[0];

    await client.query(
      `INSERT INTO ledger_entries (
          transaction_id,
          ledger_account_id,
          entry_type,
          amount_kobo
       )
       VALUES ($1, $2, 'debit', $3)`,
      [transaction.id, platformAccountId, amount.toString()],
    );

    await client.query(
      `INSERT INTO ledger_entries (
          transaction_id,
          ledger_account_id,
          entry_type,
          amount_kobo
       )
       VALUES ($1, $2, 'credit', $3)`,
      [transaction.id, wallet.ledger_account_id, amount.toString()],
    );

    const balanceResult = await client.query(
      `UPDATE wallets
       SET balance_kobo = balance_kobo + $1::bigint,
           updated_at = NOW()
       WHERE id = $2
       RETURNING balance_kobo`,
      [amount.toString(), wallet.id],
    );

    const updatedBalance = BigInt(balanceResult.rows[0].balance_kobo);

    await createAuditLog(client, {
      adminUserId,
      action: "wallet.funded",
      targetType: "wallet",
      targetId: wallet.id,
      details: {
        recipientName: recipient.full_name,
        recipientEmail: recipient.email,
        amountKobo: amount.toString(),
        currency: "NGN",
        reference,
      },
      ipAddress,
      userAgent,
    });

    await createNotification(client, {
      userId: recipient.id,
      actorUserId: adminUserId,
      type: "wallet.funded",
      title: "Wallet funded",
      message: `${formatNaira(amount)} has been added to your wallet.`,
      data: {
        transactionId: transaction.id,
        reference: transaction.reference,
        amountKobo: amount.toString(),
        currency: "NGN",
      },
    });

    await client.query("COMMIT");
    transactionStarted = false;

    // Send email only after the funding transaction commits.
    // Email failure must not undo a successful wallet funding.
    try {
      await sendFundingEmail({
        recipientName: recipient.full_name,
        recipientEmail: recipient.email,
        amount,
        reference: transaction.reference,
        balance: updatedBalance,
      });
    } catch (emailError) {
      console.error("Wallet funding email failed:", emailError);
    }

    return {
      id: transaction.id,
      reference: transaction.reference,
      amountKobo: transaction.amount_kobo,
      status: transaction.status,
      recipient: {
        fullName: recipient.full_name,
        email: recipient.email,
      },
      createdAt: transaction.created_at,
    };
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
      transactionStarted = false;
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      const duplicate = await pool.query(
        `SELECT
            t.id,
            t.reference,
            t.amount_kobo,
            t.status,
            t.created_at,
            u.full_name,
            u.email
         FROM ledger_transactions t
         JOIN wallets w ON w.id = t.destination_wallet_id
         JOIN users u ON u.id = w.user_id
         WHERE t.initiated_by_user_id = $1
           AND t.idempotency_key = $2
           AND t.transaction_type = 'funding'
         LIMIT 1`,
        [adminUserId, idempotencyKey],
      );

      if (duplicate.rows.length > 0) {
        const row = duplicate.rows[0];

        if (
          BigInt(row.amount_kobo) !== amount ||
          row.email.toLowerCase() !== email
        ) {
          throw new TransferError(
            "This request key was already used for different funding.",
            409,
          );
        }

        return {
          id: row.id,
          reference: row.reference,
          amountKobo: row.amount_kobo,
          status: row.status,
          recipient: {
            fullName: row.full_name,
            email: row.email,
          },
          createdAt: row.created_at,
          reused: true,
        };
      }
    }

    throw error;
  } finally {
    client.release();
  }
}
