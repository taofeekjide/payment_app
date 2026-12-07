import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Download,
  Eye,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { DashboardLayout } from "../../layouts/DashboardLayout";
import {
  adminTransactionsService,
  type AdminTransaction,
  type LedgerEntry,
  type TransactionFilters,
} from "../../services/adminTransactionService";
import { Link } from "react-router";

function formatNaira(kobo: string | number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(kobo) / 100);
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function escapeCsv(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(transactions: AdminTransaction[]) {
  const headers = [
    "Reference",
    "Transaction Type",
    "Status",
    "Amount (NGN)",
    "Initiated By",
    "Initiator Email",
    "Sender",
    "Sender Email",
    "Recipient",
    "Recipient Email",
    "Date",
  ];

  const rows = transactions.map((transaction) => [
    transaction.reference ?? transaction.id,
    transaction.transaction_type,
    transaction.status,
    (Number(transaction.amount_kobo) / 100).toFixed(2),
    transaction.initiated_by,
    transaction.initiator_email,
    transaction.sender_name,
    transaction.sender_email,
    transaction.recipient_name,
    transaction.recipient_email,
    transaction.created_at,
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsv).join(","))
    .join("\r\n");

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `payflow-transactions-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function StatusBadge({ status }: { status: string }) {
  const isPosted = status === "posted";

  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
        isPosted ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
      }`}
    >
      {status}
    </span>
  );
}

function TransactionDetailsModal({
  transaction,
  entries,
  onClose,
}: {
  transaction: AdminTransaction;
  entries: LedgerEntry[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-gray-100 bg-white p-5">
          <div>
            <h2 className="font-bold text-gray-900">Transaction Details</h2>
            <p className="mt-1 text-xs text-gray-500">
              {transaction.reference ?? transaction.id}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
            aria-label="Close transaction details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-6 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-xs text-gray-500">Transaction amount</p>
              <p className="mt-2 text-xl font-bold text-gray-900">
                {formatNaira(transaction.amount_kobo)}
              </p>
            </div>

            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-xs text-gray-500">Status</p>
              <div className="mt-3">
                <StatusBadge status={transaction.status} />
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-semibold text-gray-900">
              Transaction information
            </h3>

            <div className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {[
                ["Reference", transaction.reference ?? transaction.id],
                ["Type", transaction.transaction_type],
                ["Initiated by", transaction.initiated_by ?? "System"],
                ["Initiator email", transaction.initiator_email ?? "—"],
                ["Sender", transaction.sender_name ?? "—"],
                ["Sender email", transaction.sender_email ?? "—"],
                ["Recipient", transaction.recipient_name ?? "—"],
                ["Recipient email", transaction.recipient_email ?? "—"],
                ["Description", transaction.description ?? "—"],
                ["Date", formatDate(transaction.created_at)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between"
                >
                  <span className="text-sm text-gray-500">{label}</span>
                  <span className="break-all text-sm font-medium capitalize text-gray-800 sm:max-w-[65%] sm:text-right">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-3 font-semibold text-gray-900">Ledger entries</h3>

            {entries.length === 0 ? (
              <p className="rounded-xl bg-gray-50 p-5 text-center text-sm text-gray-500">
                No ledger entries found.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-gray-100">
                <table className="w-full min-w-[500px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Account</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Entry</th>
                      <th className="px-4 py-3">Amount</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-4 py-3 capitalize text-gray-700">
                          {entry.account_type}
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          {entry.account_owner ?? "Platform"}
                        </td>
                        <td className="px-4 py-3 capitalize text-gray-600">
                          {entry.entry_type}
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">
                          {formatNaira(entry.amount_kobo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminTransactionsPage() {
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");

  const [selectedTransaction, setSelectedTransaction] =
    useState<AdminTransaction | null>(null);

  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadTransactions() {
      setIsLoading(true);
      setError("");

      try {
        const filters: TransactionFilters = {
          page,
          limit: 10,
          search: search.trim(),
          type,
          status,
          from,
          to,
        };

        const response =
          await adminTransactionsService.getTransactions(filters);

        if (!cancelled) {
          setTransactions(response.transactions);
          setTotal(response.pagination.total);
          setTotalPages(Math.max(1, response.pagination.totalPages));
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load transactions.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadTransactions();

    return () => {
      cancelled = true;
    };
  }, [page, search, type, status, from, to]);

  async function viewDetails(transaction: AdminTransaction) {
    setSelectedTransaction(transaction);
    setLedgerEntries([]);
    setIsLoadingDetails(true);

    try {
      const response = await adminTransactionsService.getTransaction(
        transaction.id,
      );

      setSelectedTransaction(response.transaction);
      setLedgerEntries(response.entries);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load transaction details.",
      );
      setSelectedTransaction(null);
    } finally {
      setIsLoadingDetails(false);
    }
  }

  async function exportTransactions() {
    setIsExporting(true);
    setError("");

    try {
      const firstPage = await adminTransactionsService.getTransactions({
        page: 1,
        limit: 50,
        search: search.trim(),
        type,
        status,
        from,
        to,
      });

      const allTransactions = [...firstPage.transactions];

      for (
        let currentPage = 2;
        currentPage <= firstPage.pagination.totalPages;
        currentPage += 1
      ) {
        const response = await adminTransactionsService.getTransactions({
          page: currentPage,
          limit: 50,
          search: search.trim(),
          type,
          status,
          from,
          to,
        });

        allTransactions.push(...response.transactions);
      }

      downloadCsv(allTransactions);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to export transactions.",
      );
    } finally {
      setIsExporting(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setType("");
    setStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  const hasFilters = Boolean(search || type || status || from || to);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft size={16} />
          Back to dashboard
        </Link>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-green-600">Administration</p>
            <h1 className="mt-1 text-2xl font-bold text-gray-900">
              Transaction Management
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Review and monitor PayFlow transactions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPage(1)}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => void exportTransactions()}
              disabled={isExporting || total === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={16} />
              {isExporting ? "Exporting..." : "Export CSV"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search reference, name or email..."
                className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </div>

            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="">All transaction types</option>
              <option value="transfer">Transfer</option>
              <option value="funding">Funding</option>
              <option value="withdrawal">Withdrawal</option>
              <option value="reversal">Reversal</option>
            </select>

            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="">All statuses</option>
              <option value="posted">Posted</option>
              <option value="reversed">Reversed</option>
            </select>

            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasFilters}
              className="rounded-xl border border-gray-200 px-3 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear filters
            </button>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500">
                From date
              </label>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-green-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500">
                To date
              </label>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-gray-200 px-3 py-3 text-sm outline-none focus:border-green-500"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-gray-100 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-gray-900">All Transactions</h2>
              <p className="mt-1 text-sm text-gray-500">
                {total.toLocaleString()} matching transactions
              </p>
            </div>
            <span className="text-xs text-gray-500">
              Page {page} of {totalPages}
            </span>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Loading transactions...
            </div>
          ) : transactions.length === 0 ? (
            <div className="p-12 text-center">
              <p className="font-medium text-gray-700">No transactions found</p>
              <p className="mt-1 text-sm text-gray-500">
                Try changing your search or filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">Reference</th>
                    <th className="px-5 py-4 font-medium">Type</th>
                    <th className="px-5 py-4 font-medium">Sender</th>
                    <th className="px-5 py-4 font-medium">Recipient</th>
                    <th className="px-5 py-4 font-medium">Amount</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {transactions.map((transaction) => (
                    <tr key={transaction.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-medium text-gray-800">
                        {transaction.reference ?? transaction.id.slice(0, 8)}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 capitalize text-gray-600">
                          {transaction.transaction_type === "transfer" ? (
                            <ArrowUpRight size={15} className="text-blue-600" />
                          ) : (
                            <ArrowDownLeft
                              size={15}
                              className="text-green-600"
                            />
                          )}
                          {transaction.transaction_type}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {transaction.sender_name ?? "—"}
                        </p>
                        <p className="text-xs text-gray-500">
                          {transaction.sender_email ?? ""}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {transaction.recipient_name ?? "—"}
                        </p>
                        <p className="text-xs text-gray-500">
                          {transaction.recipient_email ?? ""}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-semibold text-gray-900">
                        {formatNaira(transaction.amount_kobo)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={transaction.status} />
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-gray-500">
                        {formatDate(transaction.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => void viewDetails(transaction)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          <Eye size={14} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-gray-100 p-4">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-sm text-gray-500">
              {page} / {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </section>

        {selectedTransaction && (
          <TransactionDetailsModal
            transaction={selectedTransaction}
            entries={ledgerEntries}
            onClose={() => {
              setSelectedTransaction(null);
              setLedgerEntries([]);
            }}
          />
        )}

        {isLoadingDetails && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
            <div className="rounded-xl bg-white px-6 py-4 text-sm text-gray-600 shadow-lg">
              Loading transaction details...
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
