import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  getAdminAuditLogs,
  type AdminAuditLog,
} from "../../services/adminAuditLogsService.js";
import { Link } from "react-router";
import { DashboardLayout } from "../../layouts/DashboardLayout.js";

const actionOptions = [
  { value: "wallet.funded", label: "Wallet funded" },
  { value: "wallet.frozen", label: "Wallet frozen" },
  { value: "wallet.unfrozen", label: "Wallet unfrozen" },
  { value: "customer.suspended", label: "Customer suspended" },
  { value: "customer.reactivated", label: "Customer reactivated" },
];

function formatAction(action: string) {
  return action
    .split(".")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function actionStyle(action: string) {
  if (action.includes("funded")) {
    return "bg-emerald-50 text-emerald-700";
  }

  if (action.includes("frozen") || action.includes("suspended")) {
    return "bg-red-50 text-red-700";
  }

  if (action.includes("unfrozen") || action.includes("reactivated")) {
    return "bg-blue-50 text-blue-700";
  }

  return "bg-gray-100 text-gray-700";
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getAdminAuditLogs({
        page,
        limit: 10,
        search,
        action,
        targetType,
      });

      setLogs(response.logs);
      setTotal(response.pagination.total);
      setTotalPages(Math.max(response.pagination.totalPages, 1));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load audit logs.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, action, targetType]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
  }

  function handleActionChange(value: string) {
    setAction(value);
    setPage(1);
  }

  function handleTargetChange(value: string) {
    setTargetType(value);
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setAction("");
    setTargetType("");
    setPage(1);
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
        {/* Page heading */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <ShieldCheck size={21} />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
                <p className="text-sm text-gray-500">
                  Monitor administrative activities across PayFlow.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Total audit records</p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {total.toLocaleString()}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                <Activity size={21} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Current page records</p>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {logs.length}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <CalendarDays size={21} />
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Filter size={17} />
            Filter activity
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Search admin, email or target ID..."
                className="w-full rounded-lg border border-gray-200 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <select
              value={action}
              onChange={(event) => handleActionChange(event.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            >
              <option value="">All actions</option>
              {actionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              value={targetType}
              onChange={(event) => handleTargetChange(event.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-500"
            >
              <option value="">All target types</option>
              <option value="wallet">Wallet</option>
              <option value="customer">Customer</option>
            </select>
          </div>

          {(search || action || targetType) && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 text-sm font-medium text-violet-700 hover:text-violet-900"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Audit table */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">Activity history</h2>
            <p className="mt-1 text-xs text-gray-500">
              Administrative actions recorded by the system.
            </p>
          </div>

          {error && (
            <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
              <button
                type="button"
                onClick={() => void loadLogs()}
                className="ml-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Activity</th>
                  <th className="px-5 py-3 font-semibold">Administrator</th>
                  <th className="px-5 py-3 font-semibold">Target</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Details
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-gray-500"
                    >
                      Loading audit records...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center">
                      <Activity
                        className="mx-auto mb-3 text-gray-300"
                        size={30}
                      />
                      <p className="font-medium text-gray-700">
                        No audit records found
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Try changing your search or filters.
                      </p>
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="transition hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${actionStyle(log.action)}`}
                        >
                          {formatAction(log.action)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">
                          {log.admin_name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {log.admin_email}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium capitalize text-gray-800">
                          {log.target_type}
                        </p>
                        <p className="mt-1 max-w-[180px] truncate font-mono text-xs text-gray-500">
                          {log.target_id ?? "—"}
                        </p>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-gray-600">
                        <div className="flex items-center gap-2">
                          <Clock size={14} className="text-gray-400" />
                          {formatDate(log.created_at)}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
                        >
                          <Eye size={14} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-gray-500">
              Page {page} of {totalPages} · {total.toLocaleString()} records
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Details modal */}
        {selectedLog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setSelectedLog(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="audit-modal-title"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2
                    id="audit-modal-title"
                    className="text-lg font-bold text-gray-900"
                  >
                    Audit record details
                  </h2>
                  <p className="mt-1 text-xs text-gray-500">
                    Complete information about this administrative action.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                  aria-label="Close details"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-5 p-6">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Action
                  </p>
                  <span
                    className={`inline-flex rounded-full px-3 py-1.5 text-sm font-semibold ${actionStyle(selectedLog.action)}`}
                  >
                    {formatAction(selectedLog.action)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-gray-500">Administrator</p>
                    <p className="mt-1 font-semibold text-gray-900">
                      {selectedLog.admin_name}
                    </p>
                    <p className="text-sm text-gray-500">
                      {selectedLog.admin_email}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Date and time</p>
                    <p className="mt-1 font-medium text-gray-900">
                      {formatDate(selectedLog.created_at)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Target type</p>
                    <p className="mt-1 font-medium capitalize text-gray-900">
                      {selectedLog.target_type}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Target ID</p>
                    <p className="mt-1 break-all font-mono text-xs text-gray-800">
                      {selectedLog.target_id ?? "Not provided"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">IP address</p>
                    <p className="mt-1 font-mono text-sm text-gray-800">
                      {selectedLog.ip_address ?? "Not recorded"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Audit record ID</p>
                    <p className="mt-1 break-all font-mono text-xs text-gray-800">
                      {selectedLog.id}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Event details
                  </p>
                  <pre className="overflow-x-auto rounded-xl bg-gray-950 p-4 text-xs leading-6 text-emerald-300">
                    {JSON.stringify(selectedLog.details, null, 2)}
                  </pre>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                    User agent
                  </p>
                  <p className="break-all rounded-lg bg-gray-50 p-3 text-xs leading-5 text-gray-600">
                    {selectedLog.user_agent ?? "Not recorded"}
                  </p>
                </div>
              </div>

              <div className="flex justify-end border-t border-gray-100 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
