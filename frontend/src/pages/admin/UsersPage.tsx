import { useCallback, useEffect, useState } from "react";
import {
  Users,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  UserRound,
  Eye,
  Ban,
  CheckCircle2,
  X,
  ArrowLeft,
} from "lucide-react";

import { DashboardLayout } from "../../layouts/DashboardLayout";
import { Input } from "../../components/Input";
import { Button } from "../../components/Button";
import {
  adminUsersService,
  type AdminUser,
  type AdminUserDetails,
} from "../../services/adminUsersService";
import { Link } from "react-router";

function formatNaira(kobo: string, currency = "NGN") {
  const amount = Number(BigInt(kobo || "0")) / 100;

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

export default function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionId, setActionId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserDetails | null>(
    null,
  );
  const [detailsLoading, setDetailsLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await adminUsersService.getUsers(page, search);

      setUsers(response.users);
      setTotalUsers(response.pagination.total);
      setTotalPages(Math.max(1, response.pagination.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function viewUser(userId: string) {
    try {
      setDetailsLoading(true);
      setSelectedUser(null);

      const user = await adminUsersService.getUser(userId);
      setSelectedUser(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load user details.",
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  async function toggleStatus(user: AdminUser) {
    const nextStatus = user.status === "active" ? "suspended" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus === "suspended" ? "suspend" : "reactivate"
      } ${user.fullName}'s account?`,
    );

    if (!confirmed) return;

    try {
      setActionId(user.id);
      setError("");

      const updatedUser = await adminUsersService.updateStatus(
        user.id,
        nextStatus,
      );

      setUsers((current) =>
        current.map((item) =>
          item.id === updatedUser.id
            ? { ...item, status: updatedUser.status }
            : item,
        ),
      );

      setSelectedUser((current: AdminUserDetails | null) =>
        current?.id === updatedUser.id
          ? { ...current, status: updatedUser.status }
          : current,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update account.",
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <Link
          to="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft size={16} />
          Back to dashboard
        </Link>
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-400">Administration</p>
            <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              User Management
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              View and manage PayFlow customer accounts.
            </p>
          </div>

          <Button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="flex items-center gap-2"
          >
            <RefreshCw size={16} />
            Refresh
          </Button>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500">Registered users</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {totalUsers.toLocaleString("en-NG")}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Users size={21} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500">Current page</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {page} / {totalPages}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <UserRound size={21} />
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">All users</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search and manage registered accounts.
              </p>
            </div>

            <div className="w-full sm:max-w-sm">
              <Input
                id="userSearch"
                label="Search users"
                placeholder="Search name or email..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          {error && (
            <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
              Loading users...
            </div>
          ) : users.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <Users size={32} className="text-slate-300" />
              <p className="mt-3 font-semibold text-slate-800">
                No users found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try another name or email address.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">User</th>
                      <th className="px-5 py-4 font-semibold">
                        Wallet balance
                      </th>
                      <th className="px-5 py-4 font-semibold">Role</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 font-semibold">Joined</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {users.map((user) => (
                      <tr
                        key={user.id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-bold text-emerald-700">
                              {user.fullName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">
                                {user.fullName}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {user.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-sm font-semibold text-slate-800">
                          {formatNaira(user.balanceKobo, user.currency)}
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-slate-600">
                            {user.role === "admin" && <ShieldCheck size={14} />}
                            {user.role}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              user.status === "active"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {user.status}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-500">
                          {formatDate(user.createdAt)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => viewUser(user.id)}
                              title="View user"
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                            >
                              <Eye size={17} />
                            </button>

                            {user.role === "customer" && (
                              <button
                                type="button"
                                disabled={actionId === user.id}
                                onClick={() => toggleStatus(user)}
                                title={
                                  user.status === "active"
                                    ? "Suspend account"
                                    : "Reactivate account"
                                }
                                className={`rounded-lg p-2 disabled:opacity-50 ${
                                  user.status === "active"
                                    ? "text-red-500 hover:bg-red-50"
                                    : "text-emerald-600 hover:bg-emerald-50"
                                }`}
                              >
                                {user.status === "active" ? (
                                  <Ban size={17} />
                                ) : (
                                  <CheckCircle2 size={17} />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
                <p className="text-xs text-slate-500">
                  Showing {users.length} of {totalUsers} users
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => current - 1)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft size={17} />
                  </button>

                  <span className="px-2 text-sm font-medium text-slate-700">
                    {page} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => current + 1)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {detailsLoading && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
            <div className="rounded-xl bg-white px-6 py-5 text-sm text-slate-600 shadow-xl">
              Loading customer details...
            </div>
          </div>
        )}

        {selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Customer details
                  </p>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">
                    {selectedUser.fullName}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedUser.email}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                  aria-label="Close details"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Wallet balance</p>
                  <p className="mt-2 text-lg font-bold text-slate-900">
                    {formatNaira(
                      selectedUser.balanceKobo,
                      selectedUser.currency,
                    )}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Account status</p>
                  <p className="mt-2 text-lg font-bold capitalize text-slate-900">
                    {selectedUser.status}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Account role</p>
                  <p className="mt-2 font-semibold capitalize text-slate-900">
                    {selectedUser.role}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Wallet status</p>
                  <p className="mt-2 font-semibold capitalize text-slate-900">
                    {selectedUser.walletStatus || "No wallet"}
                  </p>
                </div>
              </div>

              <div className="mt-5 text-xs text-slate-500">
                Registered: {formatDate(selectedUser.createdAt)}
              </div>

              <div className="mt-6 flex flex-wrap justify-end gap-3">
                {selectedUser.role === "customer" && (
                  <Button
                    type="button"
                    disabled={actionId === selectedUser.id}
                    onClick={async () => {
                      const current = users.find(
                        (item) => item.id === selectedUser.id,
                      );
                      if (current) await toggleStatus(current);
                    }}
                    className={
                      selectedUser.status === "active"
                        ? "bg-red-600 hover:bg-red-700"
                        : ""
                    }
                  >
                    {selectedUser.status === "active"
                      ? "Suspend account"
                      : "Reactivate account"}
                  </Button>
                )}

                <Button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="bg-slate-200 text-slate-700 hover:bg-slate-300"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
