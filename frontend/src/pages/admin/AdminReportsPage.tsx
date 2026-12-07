import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  RefreshCw,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getAdminReports,
  type AdminReports,
} from "../../services/adminReportsService.js";
import { Link } from "react-router";
import { DashboardLayout } from "../../layouts/DashboardLayout.js";

const formatNaira = (kobo: string | number) => {
  const naira = Number(kobo) / 100;

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(naira);
};

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
  });

const formatLabel = (value: string) =>
  value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const chartColors = ["#7c3aed", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444"];

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconColor,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Activity;
  iconColor: string;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <h3 className="mt-3 text-2xl font-bold text-gray-900">{value}</h3>
          <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
        </div>
        <div className={`rounded-xl p-3 ${iconColor}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<AdminReports | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getAdminReports();
      setReports(response.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  if (loading && !reports) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <RefreshCw
            className="mx-auto animate-spin text-violet-600"
            size={28}
          />
          <p className="mt-3 text-sm text-gray-500">
            Loading reports and analytics...
          </p>
        </div>
      </div>
    );
  }

  if (error && !reports) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-semibold text-red-700">Unable to load reports</p>
        <p className="mt-1 text-sm text-red-600">{error}</p>
        <button
          type="button"
          onClick={() => void loadReports()}
          className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!reports) return null;

  const transactionTrend = reports.dailyTransactions.map((item) => ({
    ...item,
    dateLabel: formatDate(item.date),
    volume: Number(item.volume_kobo) / 100,
  }));

  const registrationTrend = reports.dailyRegistrations.map((item) => ({
    ...item,
    dateLabel: formatDate(item.date),
  }));

  const transactionTypeData = reports.transactionBreakdown.reduce<
    { name: string; value: number }[]
  >((result, item) => {
    const existing = result.find(
      (entry) => entry.name === item.transaction_type,
    );

    if (existing) {
      existing.value += item.transaction_count;
    } else {
      result.push({
        name: item.transaction_type,
        value: item.transaction_count,
      });
    }

    return result;
  }, []);

  const transactionStatusData = reports.transactionBreakdown.reduce<
    { name: string; value: number }[]
  >((result, item) => {
    const existing = result.find((entry) => entry.name === item.status);

    if (existing) {
      existing.value += item.transaction_count;
    } else {
      result.push({
        name: item.status,
        value: item.transaction_count,
      });
    }

    return result;
  }, []);

  const totalVolume = reports.transactions.total_transaction_volume_kobo;
  const successfulRate =
    reports.transactions.total_transactions > 0
      ? (
          (reports.transactions.successful_transactions /
            reports.transactions.total_transactions) *
          100
        ).toFixed(1)
      : "0.0";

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
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-violet-100 p-3 text-violet-700">
                <BarChart3 size={23} />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Reports & Analytics
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Monitor PayFlow's financial and operational performance.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh reports
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Transaction summary */}
        <div>
          <h2 className="mb-3 font-semibold text-gray-900">
            Transaction performance
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total transactions"
              value={reports.transactions.total_transactions.toLocaleString()}
              subtitle="All recorded transactions"
              icon={Activity}
              iconColor="bg-violet-50 text-violet-700"
            />
            <StatCard
              title="Successful transactions"
              value={reports.transactions.successful_transactions.toLocaleString()}
              subtitle={`${successfulRate}% success rate`}
              icon={CheckCircle2}
              iconColor="bg-emerald-50 text-emerald-700"
            />
            <StatCard
              title="Pending transactions"
              value={reports.transactions.pending_transactions.toLocaleString()}
              subtitle="Awaiting completion"
              icon={Clock3}
              iconColor="bg-amber-50 text-amber-700"
            />
            <StatCard
              title="Unsuccessful transactions"
              value={reports.transactions.unsuccessful_transactions.toLocaleString()}
              subtitle="Failed or reversed"
              icon={XCircle}
              iconColor="bg-red-50 text-red-700"
            />
          </div>
        </div>

        {/* Financial summary */}
        <div>
          <h2 className="mb-3 font-semibold text-gray-900">
            Financial overview
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl bg-gradient-to-br from-violet-700 to-indigo-800 p-6 text-white shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-violet-100">
                    Total successful transaction volume
                  </p>
                  <h3 className="mt-3 text-2xl font-bold sm:text-3xl">
                    {formatNaira(totalVolume)}
                  </h3>
                </div>
                <div className="rounded-xl bg-white/15 p-3">
                  <ArrowUpRight size={24} />
                </div>
              </div>
              <p className="mt-4 text-xs text-violet-100">
                Sum of posted ledger transactions
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Total wallet balances</p>
                  <h3 className="mt-3 text-2xl font-bold text-gray-900 sm:text-3xl">
                    {formatNaira(reports.wallets.total_wallet_balance_kobo)}
                  </h3>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
                  <Wallet size={24} />
                </div>
              </div>
              <p className="mt-4 text-xs text-gray-500">
                Combined balances across all wallets
              </p>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="mb-5">
              <h2 className="font-semibold text-gray-900">
                Daily transaction volume
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Successful transaction value over the last 30 days
              </p>
            </div>

            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={transactionTrend}>
                  <defs>
                    <linearGradient
                      id="volumeGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#7c3aed"
                        stopOpacity={0.25}
                      />
                      <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11 }}
                    interval="preserveStartEnd"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value: number) =>
                      value >= 1000000
                        ? `₦${(value / 1000000).toFixed(1)}m`
                        : value >= 1000
                          ? `₦${(value / 1000).toFixed(0)}k`
                          : `₦${value}`
                    }
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatNaira(Number(value) * 100),
                      "Volume",
                    ]}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="volume"
                    stroke="#7c3aed"
                    strokeWidth={2}
                    fill="url(#volumeGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="mb-5">
              <h2 className="font-semibold text-gray-900">
                Daily transaction count
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Number of transactions recorded each day
              </p>
            </div>

            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={transactionTrend}>
                  <defs>
                    <linearGradient
                      id="countGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#0ea5e9"
                        stopOpacity={0.25}
                      />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="dateLabel"
                    tick={{ fontSize: 11 }}
                    interval="preserveStartEnd"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="transaction_count"
                    name="Transactions"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    fill="url(#countGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Breakdown charts */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="font-semibold text-gray-900">
              Transactions by type
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Distribution of recorded transaction types
            </p>

            {transactionTypeData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-gray-400">
                No transaction data available
              </div>
            ) : (
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={transactionTypeData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      innerRadius={52}
                      paddingAngle={3}
                    >
                      {transactionTypeData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={chartColors[index % chartColors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend formatter={(value) => formatLabel(String(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="font-semibold text-gray-900">
              Transactions by status
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Current status distribution
            </p>

            {transactionStatusData.length === 0 ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-gray-400">
                No transaction data available
              </div>
            ) : (
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={transactionStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      innerRadius={52}
                      paddingAngle={3}
                    >
                      {transactionStatusData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={chartColors[index % chartColors.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend formatter={(value) => formatLabel(String(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Customer and wallet statistics */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Customer overview
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Customer account statistics
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
                <Users size={21} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">Total</p>
                <p className="mt-2 text-xl font-bold text-gray-900">
                  {reports.customers.total_customers}
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700">Active</p>
                <p className="mt-2 text-xl font-bold text-emerald-800">
                  {reports.customers.active_customers}
                </p>
              </div>
              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xs text-red-700">Suspended</p>
                <p className="mt-2 text-xl font-bold text-red-800">
                  {reports.customers.suspended_customers}
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-gray-100 pt-5">
              <h3 className="mb-3 text-sm font-semibold text-gray-800">
                Daily registrations
              </h3>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={registrationTrend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="dateLabel"
                      tick={{ fontSize: 10 }}
                      interval="preserveStartEnd"
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="registrations"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">Wallet overview</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Wallet status and availability
                </p>
              </div>
              <div className="rounded-xl bg-violet-50 p-3 text-violet-700">
                <Wallet size={21} />
              </div>
            </div>

            <div className="space-y-5">
              {[
                {
                  label: "Active wallets",
                  value: reports.wallets.active_wallets,
                  color: "bg-emerald-500",
                },
                {
                  label: "Frozen wallets",
                  value: reports.wallets.frozen_wallets,
                  color: "bg-amber-500",
                },
                {
                  label: "Closed wallets",
                  value: reports.wallets.closed_wallets,
                  color: "bg-gray-400",
                },
              ].map((item) => {
                const percentage =
                  reports.wallets.total_wallets > 0
                    ? (item.value / reports.wallets.total_wallets) * 100
                    : 0;

                return (
                  <div key={item.label}>
                    <div className="mb-2 flex items-center justify-between text-sm">
                      <span className="text-gray-600">{item.label}</span>
                      <span className="font-semibold text-gray-900">
                        {item.value}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="grid grid-cols-2 gap-3 border-t border-gray-100 pt-5">
                <div>
                  <p className="text-xs text-gray-500">Total wallets</p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {reports.wallets.total_wallets}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Total customers</p>
                  <p className="mt-1 text-xl font-bold text-gray-900">
                    {reports.customers.total_customers}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Transaction breakdown table */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">
              Transaction breakdown
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Transaction counts and successful volume by type and status.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Type</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Count</th>
                  <th className="px-5 py-3 font-semibold">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {reports.transactionBreakdown.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-gray-500"
                    >
                      No transaction records available.
                    </td>
                  </tr>
                ) : (
                  reports.transactionBreakdown.map((item) => (
                    <tr key={`${item.transaction_type}-${item.status}`}>
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {formatLabel(item.transaction_type)}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium capitalize text-gray-700">
                          {item.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-gray-700">
                        {item.transaction_count.toLocaleString()}
                      </td>
                      <td className="px-5 py-4 font-medium text-gray-900">
                        {formatNaira(item.volume_kobo)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-gray-400">
          Reports reflect the current database records. Transaction trends and
          customer registrations cover the last 30 calendar days.
        </p>
      </div>
    </DashboardLayout>
  );
}
