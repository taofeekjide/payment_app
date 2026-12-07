import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LoaderCircle,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { transferService } from "../services/transferService";
import { DashboardLayout } from "../layouts/DashboardLayout";

function nairaToKobo(value: string): string | null {
  const normalized = value.trim().replace(/,/g, "");

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const [naira, fraction = ""] = normalized.split(".");
  const kobo = `${fraction}00`.slice(0, 2);

  try {
    return (BigInt(naira) * 100n + BigInt(kobo)).toString();
  } catch {
    return null;
  }
}

function formatNaira(kobo: string): string {
  const amount = BigInt(kobo);
  const naira = amount / 100n;
  const fraction = (amount % 100n).toString().padStart(2, "0");

  return `₦${new Intl.NumberFormat("en-NG").format(naira)}.${fraction}`;
}

export default function SendMoneyPage() {
  const navigate = useNavigate();

  const [recipientEmail, setRecipientEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<{
    reference: string;
    amountKobo: string;
    recipientName: string;
  } | null>(null);

  const requestKey = useRef<string | null>(null);

  const amountKobo = nairaToKobo(amount);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const email = recipientEmail.trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid recipient email address.");
      return;
    }

    if (!amountKobo || BigInt(amountKobo) <= 0n) {
      setError("Enter a valid amount greater than zero.");
      return;
    }

    if (description.length > 120) {
      setError("Description cannot exceed 120 characters.");
      return;
    }

    setLoading(true);

    const key = requestKey.current ?? crypto.randomUUID();
    requestKey.current = key;

    try {
      const response = await transferService.sendMoney(email, amountKobo, key);

      setSuccess({
        reference: response.transfer.reference,
        amountKobo: response.transfer.amountKobo,
        recipientName: response.transfer.recipient.fullName,
      });

      requestKey.current = null;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Transfer could not be completed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={34} />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            Transfer successful!
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Your money has been sent successfully.
          </p>

          <p className="mt-7 text-sm text-slate-500">Amount sent</p>
          <p className="mt-1 text-3xl font-bold text-slate-900">
            {formatNaira(success.amountKobo)}
          </p>

          <div className="my-7 rounded-xl bg-slate-50 p-4 text-left">
            <div className="flex justify-between gap-4 py-2 text-sm">
              <span className="text-slate-500">Recipient</span>
              <span className="font-semibold text-slate-800">
                {success.recipientName}
              </span>
            </div>
            <div className="flex justify-between gap-4 py-2 text-sm">
              <span className="text-slate-500">Reference</span>
              <span className="break-all text-right font-medium text-slate-800">
                {success.reference}
              </span>
            </div>
          </div>

          <Button className="w-full" onClick={() => navigate("/dashboard")}>
            Back to dashboard
          </Button>

          <Link
            to="/dashboard/transactions"
            className="mt-4 inline-block text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            View transaction history
          </Link>
        </div>
      </div>
    );
  }

  return (
    <DashboardLayout>
    <div className="mx-auto max-w-2xl">
      <Link
        to="/dashboard"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft size={16} />
        Back to dashboard
      </Link>

      <div className="mb-7">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <Send size={22} />
        </div>

        <h1 className="text-2xl font-bold text-slate-900">Send money</h1>

        <p className="mt-1 text-sm text-slate-500">
          Transfer funds instantly to another PayFlow wallet.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <Input
          id="recipientEmail"
          label="Recipient email"
          type="email"
          placeholder="recipient@example.com"
          value={recipientEmail}
          onChange={(event) => setRecipientEmail(event.target.value)}
          required
          autoComplete="email"
        />

        <div>
          <Input
            id="amount"
            label="Amount (NGN)"
            type="number"
            placeholder="e.g. 5000"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            min="0.01"
            step="0.01"
            required
          />

          {amountKobo && BigInt(amountKobo) > 0n && (
            <p className="mt-2 text-xs text-slate-500">
              You are sending {formatNaira(amountKobo)}
            </p>
          )}
        </div>

        <Input
          id="description"
          label="Description (optional)"
          type="text"
          placeholder="What is this payment for?"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={120}
        />

        <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
          <ShieldCheck size={20} className="mt-0.5 shrink-0 text-emerald-600" />
          <p className="text-xs leading-5 text-slate-600">
            Transfers are processed immediately. Please confirm that the
            recipient email address is correct before sending.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            {error}
          </div>
        )}

        <Button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <LoaderCircle size={18} className="animate-spin" />
              Processing transfer...
            </>
          ) : (
            <>
              Send money
              <ArrowRight size={18} />
            </>
          )}
        </Button>
      </form>
    </div>
    </DashboardLayout>
  );
}
