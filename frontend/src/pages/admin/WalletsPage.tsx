import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Search,
  Wallet,
  Eye,
  Snowflake,
  Unlock,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  ArrowLeft,
} from "lucide-react";

import { Button } from "../../components/Button.js";
import {
  getAdminWallets,
  getAdminWalletDetails,
  updateAdminWalletStatus,
  type AdminWallet,
  type WalletDetailsResponse,
} from "../../services/adminWalletsService.js";

import { DashboardLayout } from "../../layouts/DashboardLayout.js";
import { Link } from "react-router";

function formatNaira(kobo: string) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(kobo) / 100);
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: "bg-green-100 text-green-700",
    frozen: "bg-blue-100 text-blue-700",
    closed: "bg-gray-100 text-gray-600",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        styles[status] ?? "bg-gray-100 text-gray-600"
      }`}
    >
      {status}
    </span>
  );
}

export default function WalletsPage() {
  const [wallets, setWallets] = useState<AdminWallet[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedWallet, setSelectedWallet] =
    useState<WalletDetailsResponse | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadWallets = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getAdminWallets({
        page,
        limit: 10,
        search,
        status,
      });

      setWallets(response.wallets);
      setTotal(response.pagination.total);
      setTotalPages(Math.max(response.pagination.totalPages, 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load wallets.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    void loadWallets();
  }, [loadWallets]);

  async function viewWallet(id: string) {
    setDetailsLoading(true);
    setSelectedWallet(null);

    try {
      const response = await getAdminWalletDetails(id);
      setSelectedWallet(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load wallet details.",
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  async function changeWalletStatus() {
    if (!selectedWallet) return;

    const wallet = selectedWallet.wallet;
    const nextStatus = wallet.status === "frozen" ? "active" : "frozen";

    const confirmed = window.confirm(
      nextStatus === "frozen"
        ? "Freeze this wallet? It will no longer be able to send or receive money."
        : "Unfreeze this wallet and allow transactions again?",
    );

    if (!confirmed) return;

    setActionLoading(true);
    setError("");

    try {
      await updateAdminWalletStatus(wallet.id, nextStatus);

      const refreshed = await getAdminWalletDetails(wallet.id);
      setSelectedWallet(refreshed);
      await loadWallets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update wallet.");
    } finally {
      setActionLoading(false);
    }
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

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
            <h1 className="text-2xl font-bold text-gray-900">
              Wallet Management
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              View customer wallets, monitor balances and manage wallet access.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3">
            <Wallet className="text-green-600" size={20} />
            <div>
              <p className="text-xs text-gray-500">Customer wallets</p>
              <p className="font-bold text-gray-900">
                {total.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <form onSubmit={applySearch} className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search name, email or wallet ID"
                  className="w-full rounded-lg border border-gray-200 py-3 pl-10 pr-3 text-sm outline-none focus:border-green-500"
                />
              </div>

              <Button type="submit">Search</Button>
            </form>

            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="">All wallet statuses</option>
              <option value="active">Active</option>
              <option value="frozen">Frozen</option>
              <option value="closed">Closed</option>
            </select>

            <button
              type="button"
              onClick={() => void loadWallets()}
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Wallet ID</th>
                  <th className="px-5 py-4">Balance</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Created</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-gray-500"
                    >
                      Loading wallets...
                    </td>
                  </tr>
                ) : wallets.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-gray-500"
                    >
                      No wallets found.
                    </td>
                  </tr>
                ) : (
                  wallets.map((wallet) => (
                    <tr key={wallet.id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">
                          {wallet.full_name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {wallet.email}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-mono text-xs text-gray-600">
                        {wallet.id.slice(0, 8)}...
                      </td>

                      <td className="px-5 py-4 font-semibold text-gray-900">
                        {formatNaira(wallet.balance_kobo)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={wallet.status} />
                      </td>

                      <td className="px-5 py-4 text-gray-500">
                        {new Date(wallet.created_at).toLocaleDateString(
                          "en-NG",
                        )}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => void viewWallet(wallet.id)}
                          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50"
                        >
                          <Eye size={16} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-4">
            <p className="text-sm text-gray-500">
              Page {page} of {totalPages}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>

        {(detailsLoading || selectedWallet) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
              {detailsLoading ? (
                <div className="p-12 text-center text-gray-500">
                  Loading wallet details...
                </div>
              ) : selectedWallet ? (
                <>
                  <div className="flex items-center justify-between border-b border-gray-100 p-5">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">
                        Wallet Details
                      </h2>
                      <p className="text-sm text-gray-500">
                        Customer wallet information and activity
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedWallet(null)}
                      className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="space-y-6 p-5">
                    <div className="flex flex-col justify-between gap-4 rounded-xl bg-gray-50 p-5 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm text-gray-500">
                          Available balance
                        </p>
                        <p className="mt-1 text-2xl font-bold text-gray-900">
                          {formatNaira(selectedWallet.wallet.balance_kobo)}
                        </p>
                        <p className="mt-2 text-sm font-medium text-gray-800">
                          {selectedWallet.wallet.full_name}
                        </p>
                        <p className="text-sm text-gray-500">
                          {selectedWallet.wallet.email}
                        </p>
                      </div>

                      <div className="flex flex-col items-start gap-3 sm:items-end">
                        <StatusBadge status={selectedWallet.wallet.status} />

                        {selectedWallet.wallet.status !== "closed" && (
                          <Button
                            type="button"
                            disabled={actionLoading}
                            onClick={changeWalletStatus}
                            className={
                              selectedWallet.wallet.status === "frozen"
                                ? "bg-green-600 hover:bg-green-700"
                                : "bg-blue-600 hover:bg-blue-700"
                            }
                          >
                            {selectedWallet.wallet.status === "frozen" ? (
                              <span className="flex items-center gap-2">
                                <Unlock size={16} />
                                {actionLoading
                                  ? "Updating..."
                                  : "Unfreeze wallet"}
                              </span>
                            ) : (
                              <span className="flex items-center gap-2">
                                <Snowflake size={16} />
                                {actionLoading
                                  ? "Updating..."
                                  : "Freeze wallet"}
                              </span>
                            )}
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-gray-200 p-4">
                        <p className="text-xs text-gray-500">Wallet ID</p>
                        <p className="mt-2 break-all font-mono text-xs text-gray-800">
                          {selectedWallet.wallet.id}
                        </p>
                      </div>

                      <div className="rounded-xl border border-gray-200 p-4">
                        <p className="text-xs text-gray-500">Wallet created</p>
                        <p className="mt-2 text-sm font-medium text-gray-800">
                          {formatDate(selectedWallet.wallet.created_at)}
                        </p>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 font-semibold text-gray-900">
                        Recent Wallet Activity
                      </h3>

                      {selectedWallet.transactions.length === 0 ? (
                        <div className="rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
                          No wallet transactions found.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-gray-200">
                          <table className="w-full min-w-[600px] text-left text-sm">
                            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                              <tr>
                                <th className="px-4 py-3">Transaction</th>
                                <th className="px-4 py-3">Direction</th>
                                <th className="px-4 py-3">Amount</th>
                                <th className="px-4 py-3">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {selectedWallet.transactions.map(
                                (transaction) => (
                                  <tr key={transaction.id}>
                                    <td className="px-4 py-3">
                                      <p className="font-medium capitalize text-gray-900">
                                        {transaction.transaction_type}
                                      </p>
                                      <p className="mt-1 text-xs text-gray-500">
                                        {transaction.reference}
                                      </p>
                                      <p className="mt-1 text-xs text-gray-500">
                                        {transaction.description}
                                      </p>
                                    </td>

                                    <td className="px-4 py-3">
                                      <span className="inline-flex items-center gap-1 capitalize text-gray-700">
                                        {transaction.wallet_direction ===
                                        "credit" ? (
                                          <ArrowDownLeft
                                            size={15}
                                            className="text-green-600"
                                          />
                                        ) : (
                                          <ArrowUpRight
                                            size={15}
                                            className="text-red-500"
                                          />
                                        )}
                                        {transaction.wallet_direction}
                                      </span>
                                      {transaction.other_party && (
                                        <p className="mt-1 text-xs text-gray-500">
                                          {transaction.other_party}
                                        </p>
                                      )}
                                    </td>

                                    <td className="px-4 py-3 font-semibold text-gray-900">
                                      {formatNaira(transaction.amount_kobo)}
                                    </td>

                                    <td className="px-4 py-3 text-xs text-gray-500">
                                      {formatDate(transaction.created_at)}
                                    </td>
                                  </tr>
                                ),
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
