import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowLeft, CheckCircle2, Wallet } from "lucide-react";
import { Input } from "../../components/Input";
import { Button } from "../../components/Button";
import { DashboardLayout } from "../../layouts/DashboardLayout";
import { adminService } from "../../services/adminService";

function nairaToKobo(value: string): string {
  const amount = value.trim();

  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    throw new Error("Enter a valid amount with up to 2 decimal places.");
  }

  const [naira, kobo = ""] = amount.split(".");
  const result = BigInt(naira) * 100n + BigInt(kobo.padEnd(2, "0"));

  if (result <= 0n) {
    throw new Error("Amount must be greater than zero.");
  }

  return result.toString();
}

export default function FundWalletPage() {
  const [recipientEmail, setRecipientEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  const pendingRequest = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");
    setReference("");

    const email = recipientEmail.trim().toLowerCase();
    const fingerprint = `${email}:${amount.trim()}`;

    try {
      const amountKobo = nairaToKobo(amount);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Enter a valid recipient email address.");
      }

      if (
        !pendingRequest.current ||
        pendingRequest.current.fingerprint !== fingerprint
      ) {
        pendingRequest.current = {
          fingerprint,
          key: crypto.randomUUID(),
        };
      }

      setLoading(true);

      const response = await adminService.fundWallet(
        email,
        amountKobo,
        pendingRequest.current.key,
      );

      setMessage(response.message || "Wallet funded successfully.");
      setReference(response.funding?.reference || "");

      setRecipientEmail("");
      setAmount("");
      pendingRequest.current = null;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to fund wallet. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-8">
        <div>
          <Link
            to="/dashboard"
            className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft size={16} />
            Back to dashboard
          </Link>

          <h1 className="text-2xl font-bold text-slate-900">Fund a wallet</h1>
          <p className="mt-2 text-sm text-slate-500">
            Add test funds to a customer's PayFlow wallet.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-8 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Wallet size={23} />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">Wallet funding</h2>
              <p className="text-sm text-slate-500">Admin-only operation</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <Input
              id="recipientEmail"
              label="Recipient email address"
              type="email"
              placeholder="customer@example.com"
              value={recipientEmail}
              onChange={(event) => setRecipientEmail(event.target.value)}
              required
            />

            <Input
              id="amount"
              label="Amount (NGN)"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="5000.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={18} />
                  {message}
                </div>
                {reference && (
                  <p className="mt-2 text-xs">Reference: {reference}</p>
                )}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Processing..." : "Fund Wallet"}
            </Button>
          </form>

          <p className="mt-5 text-xs leading-5 text-slate-400">
            This is a simulated funding operation for PayFlow testing. Each new
            funding request receives a unique idempotency key automatically.
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}
