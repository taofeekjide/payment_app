import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Clock3,
  RefreshCw,
} from "lucide-react";
import { Button } from "../components/Button";
import { transactionService } from "../services/transactionService";
import type { Transaction } from "../types/transaction";
import { DashboardLayout } from "../layouts/DashboardLayout";


function formatNaira(kobo: string) {
  const amount = BigInt(kobo);
  const naira = amount / 100n;
  const fraction = (amount % 100n).toString().padStart(2, "0");

  return `₦${new Intl.NumberFormat("en-NG").format(naira)}.${fraction}`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadTransactions() {
    try {
      setError("");
      setLoading(true);
      const data = await transactionService.getTransactions();
      setTransactions(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load transactions.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTransactions();
  }, []);

  return (
    <DashboardLayout>
    <div className="mx-auto max-w-5xl">
      <Link
        to="/dashboard"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft size={16} />
        Back to dashboard
      </Link>

      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transactions</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review your wallet activity and payment history.
          </p>
        </div>

        <Button
          type="button"
          className="flex items-center gap-2 border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          onClick={loadTransactions}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-slate-500">
            <Clock3 size={18} className="animate-pulse" />
            Loading transactions...
          </div>
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button className="mt-4" onClick={loadTransactions}>
              Try again
            </Button>
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Clock3 size={22} />
            </div>
            <h2 className="font-semibold text-slate-900">
              No transactions yet
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Your wallet activity will appear here.
            </p>
            <Link
              to="/dashboard/send"
              className="mt-5 inline-block text-sm font-semibold text-emerald-700"
            >
              Send your first transfer
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.map((transaction) => {
              const incoming = transaction.direction === "credit";

              return (
                <div
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5 transition hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                        incoming
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-orange-50 text-orange-600"
                      }`}
                    >
                      {incoming ? (
                        <ArrowDownLeft size={20} />
                      ) : (
                        <ArrowUpRight size={20} />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {transaction.type === "funding"
                          ? "Wallet funding"
                          : incoming
                            ? `Received from ${transaction.counterpartyName}`
                            : `Sent to ${transaction.counterpartyName}`}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(transaction.createdAt)}
                      </p>

                      <p className="mt-1 truncate text-xs text-slate-400">
                        Ref: {transaction.reference}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className={`text-sm font-bold ${
                        incoming ? "text-emerald-600" : "text-slate-900"
                      }`}
                    >
                      {incoming ? "+" : "-"}
                      {formatNaira(transaction.amountKobo)}
                    </p>

                    <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium capitalize text-emerald-700">
                      {transaction.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
    </DashboardLayout>
  );
}
