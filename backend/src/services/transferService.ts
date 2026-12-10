import { randomUUID } from "node:crypto";
import { pool } from "../db.js";
import { createNotification } from "./notificationService.js";
import { sendEmail } from "./emailService.js";

type TransferInput = {
  senderUserId: string;
  recipientEmail: string;
  amountKobo: string;
  idempotencyKey: string;
};

type TransferResult = {
  id: string;
  reference: string;
  amountKobo: string;
  status: string;
  recipient: {
    fullName: string;
    email: string;
  };
  createdAt: Date;
  reused?: boolean;
};

export class TransferError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "TransferError";
  }
}

function validateAmount(amountKobo: string): bigint {
  if (!/^[0-9]+$/.test(amountKobo)) {
    throw new TransferError("Invalid transfer amount.", 400);
  }

  const amount = BigInt(amountKobo);
  const maxBigInt = 9223372036854775807n;

  if (amount <= 0n || amount > maxBigInt) {
    throw new TransferError("Invalid transfer amount.", 400);
  }

  return amount;
}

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

function createTransferEmailTemplate(input: {
  recipientName: string;
  heading: string;
  message: string;
  amount: string;
  reference: string;
  transactionLabel: string;
  counterpartyLabel: string;
  counterpartyName: string;
  successMessage: string;
}) {
  const recipientName = escapeHtml(input.recipientName);
  const heading = escapeHtml(input.heading);
  const message = escapeHtml(input.message);
  const amount = escapeHtml(input.amount);
  const reference = escapeHtml(input.reference);
  const transactionLabel = escapeHtml(input.transactionLabel);
  const counterpartyLabel = escapeHtml(input.counterpartyLabel);
  const counterpartyName = escapeHtml(input.counterpartyName);
  const successMessage = escapeHtml(input.successMessage);

  return `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background-color:#f5f7fa;font-family:Arial,sans-serif;color:#102033;">
        <div style="max-width:600px;margin:30px auto;padding:0 15px;">
          <div style="background:#102033;padding:25px;text-align:center;border-radius:14px 14px 0 0;">
            <h1 style="margin:0;color:#34d399;font-size:28px;">PayFlow</h1>
          </div>

          <div style="background:#ffffff;padding:35px 30px;border-radius:0 0 14px 14px;">
            <p style="font-size:15px;">Hello ${recipientName},</p>

            <h2 style="font-size:23px;margin-bottom:10px;">${heading}</h2>

            <p style="color:#64748b;line-height:1.7;">
              ${message}
            </p>

            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:25px;margin:25px 0;text-align:center;">
              <p style="margin:0;color:#64748b;font-size:13px;">Amount</p>
              <h1 style="margin:10px 0;color:#059669;font-size:32px;">
                ${amount}
              </h1>
              <p style="margin:0;color:#059669;font-size:13px;">
                ${successMessage}
              </p>
            </div>

            <div style="border-top:1px solid #e2e8f0;padding-top:20px;">
              <table style="width:100%;font-size:14px;border-collapse:collapse;">
                <tr>
                  <td style="padding:10px 0;color:#64748b;">${transactionLabel}</td>
                  <td style="padding:10px 0;text-align:right;font-weight:bold;">Transfer</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;color:#64748b;">${counterpartyLabel}</td>
                  <td style="padding:10px 0;text-align:right;font-weight:bold;">${counterpartyName}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;color:#64748b;">Reference</td>
                  <td style="padding:10px 0;text-align:right;font-weight:bold;word-break:break-all;">${reference}</td>
                </tr>
              </table>
            </div>

            <p style="margin-top:30px;color:#64748b;font-size:13px;line-height:1.6;">
              If you did not expect this transaction, please contact PayFlow support.
            </p>

            <p style="margin-top:25px;font-size:14px;">
              Thank you for using <strong>PayFlow</strong>.
            </p>
          </div>

          <p style="text-align:center;color:#94a3b8;font-size:12px;margin:20px 0;">
            This is an automated notification from PayFlow. Please do not reply to this email.
          </p>
        </div>
      </body>
    </html>
  `;
}

async function sendTransferEmails(input: {
  senderName: string;
  senderEmail: string;
  recipientName: string;
  recipientEmail: string;
  amount: string;
  reference: string;
}) {
  const {
    senderName,
    senderEmail,
    recipientName,
    recipientEmail,
    amount,
    reference,
  } = input;

  const senderEmailHtml = createTransferEmailTemplate({
    recipientName: senderName,
    heading: "Transfer successful!",
    message: `Your transfer to ${recipientName} has been completed successfully.`,
    amount,
    reference,
    transactionLabel: "Transaction type",
    counterpartyLabel: "Sent to",
    counterpartyName: recipientName,
    successMessage: "Your transfer was successful.",
  });

  const recipientEmailHtml = createTransferEmailTemplate({
    recipientName,
    heading: "Money received!",
    message: `You have received a transfer from ${senderName}.`,
    amount,
    reference,
    transactionLabel: "Transaction type",
    counterpartyLabel: "Received from",
    counterpartyName: senderName,
    successMessage: "Money has been credited to your wallet.",
  });

  const results = await Promise.allSettled([
    sendEmail({
      to: senderEmail,
      subject: "PayFlow - Transfer Successful",
      text: `Hello ${senderName}, you successfully sent ${amount} to ${recipientName}. Reference: ${reference}.`,
      html: senderEmailHtml,
    }),

    sendEmail({
      to: recipientEmail,
      subject: "PayFlow - Money Received",
      text: `Hello ${recipientName}, you received ${amount} from ${senderName}. Reference: ${reference}.`,
      html: recipientEmailHtml,
    }),
  ]);

  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error("Transfer email notification failed:", result.reason);
    }
  });
}

async function findExistingTransfer(
  senderUserId: string,
  idempotencyKey: string,
): Promise<TransferResult | null> {
  const result = await pool.query(
    `SELECT
        t.id,
        t.reference,
        t.amount_kobo,
        t.status,
        t.created_at,
        u.full_name AS recipient_name,
        u.email AS recipient_email
     FROM ledger_transactions t
     JOIN wallets w ON w.id = t.destination_wallet_id
     JOIN users u ON u.id = w.user_id
     WHERE t.initiated_by_user_id = $1
       AND t.idempotency_key = $2
     LIMIT 1`,
    [senderUserId, idempotencyKey],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];

  return {
    id: row.id,
    reference: row.reference,
    amountKobo: row.amount_kobo,
    status: row.status,
    recipient: {
      fullName: row.recipient_name,
      email: row.recipient_email,
    },
    createdAt: row.created_at,
    reused: true,
  };
}

export async function transferFunds(
  input: TransferInput,
): Promise<TransferResult> {
  const { senderUserId, recipientEmail, amountKobo, idempotencyKey } = input;

  const amount = validateAmount(amountKobo);
  const email = recipientEmail.trim().toLowerCase();

  if (!email || email.length > 254) {
    throw new TransferError("Enter a valid recipient email.", 400);
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    throw new TransferError("Invalid transfer request key.", 400);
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
          t.destination_wallet_id,
          u.full_name AS recipient_name,
          u.email AS recipient_email
       FROM ledger_transactions t
       JOIN wallets w ON w.id = t.destination_wallet_id
       JOIN users u ON u.id = w.user_id
       WHERE t.initiated_by_user_id = $1
         AND t.idempotency_key = $2
       LIMIT 1`,
      [senderUserId, idempotencyKey],
    );

    if (existing.rows.length > 0) {
      const row = existing.rows[0];

      if (
        BigInt(row.amount_kobo) !== amount ||
        row.recipient_email.toLowerCase() !== email
      ) {
        throw new TransferError(
          "This request key has already been used for a different transfer.",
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
          fullName: row.recipient_name,
          email: row.recipient_email,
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
      throw new TransferError("Recipient account not found.", 404);
    }

    const recipientUser = recipientResult.rows[0];

    if (recipientUser.id === senderUserId) {
      throw new TransferError("You cannot transfer money to yourself.", 400);
    }

    const senderResult = await client.query(
      `SELECT full_name, email
       FROM users
       WHERE id = $1`,
      [senderUserId],
    );

    if (senderResult.rows.length === 0) {
      throw new TransferError("Sender account not found.", 404);
    }

    const senderName = senderResult.rows[0].full_name;
    const senderEmail = senderResult.rows[0].email;

    const walletResult = await client.query(
      `SELECT
          id,
          user_id,
          ledger_account_id,
          balance_kobo,
          status
       FROM wallets
       WHERE user_id = ANY($1::uuid[])
       ORDER BY user_id
       FOR UPDATE`,
      [[senderUserId, recipientUser.id]],
    );

    const senderWallet = walletResult.rows.find(
      (wallet) => wallet.user_id === senderUserId,
    );

    const recipientWallet = walletResult.rows.find(
      (wallet) => wallet.user_id === recipientUser.id,
    );

    if (!senderWallet || !recipientWallet) {
      throw new TransferError("A wallet could not be found.", 404);
    }

    if (
      senderWallet.status !== "active" ||
      recipientWallet.status !== "active"
    ) {
      throw new TransferError(
        "One of the wallets is not available for transfers.",
        403,
      );
    }

    if (BigInt(senderWallet.balance_kobo) < amount) {
      throw new TransferError("Insufficient wallet balance.", 400);
    }

    const reference = `TRF-${randomUUID()}`;

    const transactionResult = await client.query(
      `INSERT INTO ledger_transactions (
          reference,
          transaction_type,
          status,
          initiated_by_user_id,
          description,
          source_wallet_id,
          destination_wallet_id,
          amount_kobo,
          idempotency_key
       )
       VALUES ($1, 'transfer', 'posted', $2, $3, $4, $5, $6, $7)
       RETURNING id, reference, amount_kobo, status, created_at`,
      [
        reference,
        senderUserId,
        `Transfer to ${recipientUser.full_name}`,
        senderWallet.id,
        recipientWallet.id,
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
      [transaction.id, senderWallet.ledger_account_id, amount.toString()],
    );

    await client.query(
      `INSERT INTO ledger_entries (
          transaction_id,
          ledger_account_id,
          entry_type,
          amount_kobo
       )
       VALUES ($1, $2, 'credit', $3)`,
      [transaction.id, recipientWallet.ledger_account_id, amount.toString()],
    );

    await client.query(
      `UPDATE wallets
       SET balance_kobo = balance_kobo - $1::bigint,
           updated_at = NOW()
       WHERE id = $2`,
      [amount.toString(), senderWallet.id],
    );

    await client.query(
      `UPDATE wallets
       SET balance_kobo = balance_kobo + $1::bigint,
           updated_at = NOW()
       WHERE id = $2`,
      [amount.toString(), recipientWallet.id],
    );

    // In-app notification for sender.
    await createNotification(client, {
      userId: senderUserId,
      type: "transfer.sent",
      title: "Transfer successful",
      message: `You successfully sent ${formatNaira(amount)} to ${recipientUser.full_name}.`,
      data: {
        transactionId: transaction.id,
        reference: transaction.reference,
        amountKobo: amount.toString(),
        recipientUserId: recipientUser.id,
        recipientName: recipientUser.full_name,
        recipientEmail: recipientUser.email,
      },
    });

    // In-app notification for recipient.
    await createNotification(client, {
      userId: recipientUser.id,
      actorUserId: senderUserId,
      type: "transfer.received",
      title: "Money received",
      message: `You received ${formatNaira(amount)} from ${senderName}.`,
      data: {
        transactionId: transaction.id,
        reference: transaction.reference,
        amountKobo: amount.toString(),
        senderUserId,
        senderName,
      },
    });

    await client.query("COMMIT");
    transactionStarted = false;

    // Send emails only after the database transaction commits.
    // Email failures must never reverse a successful transfer.
    try {
      await sendTransferEmails({
        senderName,
        senderEmail,
        recipientName: recipientUser.full_name,
        recipientEmail: recipientUser.email,
        amount: formatNaira(amount),
        reference: transaction.reference,
      });
    } catch (emailError) {
      console.error("Transfer email processing failed:", emailError);
    }

    return {
      id: transaction.id,
      reference: transaction.reference,
      amountKobo: transaction.amount_kobo,
      status: transaction.status,
      recipient: {
        fullName: recipientUser.full_name,
        email: recipientUser.email,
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
      const existing = await findExistingTransfer(senderUserId, idempotencyKey);

      if (existing) {
        if (
          BigInt(existing.amountKobo) !== amount ||
          existing.recipient.email.toLowerCase() !== email
        ) {
          throw new TransferError(
            "This request key has already been used for a different transfer.",
            409,
          );
        }

        return existing;
      }
    }

    throw error;
  } finally {
    client.release();
  }
}
