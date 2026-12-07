import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";

import { DashboardLayout } from "../../layouts/DashboardLayout";
import {
  adminOverviewService,
  type AdminOverviewResponse,
} from "../../services/adminOverviewService";
import { Link } from "react-router";

function formatNaira(kobo: string | number) {
  const amount = Number(kobo) / 100;

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amount);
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

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  iconClass,
}: {
  title: string;
  value: string;
  description: string;
  icon: typeof Users;
  iconClass: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <div className={`rounded-xl p-3 ${iconClass}`}>
          <Icon size={20} />
        </div>
      </div>

      <h3 className="mt-5 text-2xl font-bold text-gray-900">{value}</h3>
      <p className="mt-1 text-xs text-gray-500">{description}</p>
    </div>
  );
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadOverview() {
    try {
      setError("");
      const response = await adminOverviewService.getOverview();
      setData(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard statistics.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  const maxRegistrations = Math.max(
    1,
    ...(data?.registrations.map((item) => item.registrations) ?? [1]),
  );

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
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-green-600">Administration</p>
            <h1 className="mt-1 text-2xl font-bold text-gray-900">
              Admin Overview
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Monitor users, wallets and platform transactions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="ml-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {isLoading && !data ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500">
            Loading admin overview...
          </div>
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                title="Total Customers"
                value={data.overview.total_users.toLocaleString()}
                description="Registered customer accounts"
                icon={Users}
                iconClass="bg-blue-50 text-blue-600"
              />

              <StatCard
                title="Active Customers"
                value={data.overview.active_users.toLocaleString()}
                description="Accounts currently active"
                icon={ShieldCheck}
                iconClass="bg-green-50 text-green-600"
              />

              <StatCard
                title="Suspended Customers"
                value={data.overview.suspended_users.toLocaleString()}
                description="Accounts currently suspended"
                icon={Users}
                iconClass="bg-red-50 text-red-600"
              />

              <StatCard
                title="Total Wallets"
                value={data.overview.total_wallets.toLocaleString()}
                description="Wallets created on PayFlow"
                icon={Wallet}
                iconClass="bg-purple-50 text-purple-600"
              />

              <StatCard
                title="Total Wallet Balances"
                value={formatNaira(data.overview.total_balance_kobo)}
                description="Combined customer wallet balances"
                icon={Activity}
                iconClass="bg-amber-50 text-amber-600"
              />

              <StatCard
                title="Transfer Volume"
                value={formatNaira(data.overview.total_transfer_volume_kobo)}
                description={`${data.overview.total_transfers.toLocaleString()} posted transfers`}
                icon={ArrowUpRight}
                iconClass="bg-teal-50 text-teal-600"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div>
                  <h2 className="font-semibold text-gray-900">
                    Customer Registrations
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    New customer accounts over the last six months
                  </p>
                </div>

                <div className="mt-8 flex h-56 items-end gap-3">
                  {data.registrations.map((item) => {
                    const height =
                      (item.registrations / maxRegistrations) * 100;

                    return (
                      <div
                        key={item.month}
                        className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                      >
                        <span className="text-xs font-semibold text-gray-700">
                          {item.registrations}
                        </span>

                        <div className="flex h-full w-full items-end">
                          <div
                            className="w-full rounded-t-lg bg-green-500 transition-all"
                            style={{
                              height: `${Math.max(height, 2)}%`,
                            }}
                            title={`${item.registrations} registrations`}
                          />
                        </div>

                        <span className="text-center text-[10px] text-gray-500 sm:text-xs">
                          {item.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div>
                  <h2 className="font-semibold text-gray-900">
                    Account Summary
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Current customer account status
                  </p>
                </div>

                <div className="mt-8 space-y-6">
                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-gray-600">Active accounts</span>
                      <span className="font-semibold text-gray-900">
                        {data.overview.active_users}
                      </span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-green-500"
                        style={{
                          width: `${
                            data.overview.total_users
                              ? (data.overview.active_users /
                                  data.overview.total_users) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-gray-600">Suspended accounts</span>
                      <span className="font-semibold text-gray-900">
                        {data.overview.suspended_users}
                      </span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-red-500"
                        style={{
                          width: `${
                            data.overview.total_users
                              ? (data.overview.suspended_users /
                                  data.overview.total_users) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="rounded-xl bg-green-50 p-4">
                      <p className="text-xs text-green-700">
                        Active percentage
                      </p>
                      <p className="mt-1 text-xl font-bold text-green-800">
                        {data.overview.total_users
                          ? Math.round(
                              (data.overview.active_users /
                                data.overview.total_users) *
                                100,
                            )
                          : 0}
                        %
                      </p>
                    </div>

                    <div className="rounded-xl bg-red-50 p-4">
                      <p className="text-xs text-red-700">
                        Suspended percentage
                      </p>
                      <p className="mt-1 text-xl font-bold text-red-800">
                        {data.overview.total_users
                          ? Math.round(
                              (data.overview.suspended_users /
                                data.overview.total_users) *
                                100,
                            )
                          : 0}
                        %
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="border-b border-gray-100 p-5">
                <h2 className="font-semibold text-gray-900">
                  Recent Transactions
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Latest activity recorded on PayFlow
                </p>
              </div>

              {data.recentTransactions.length === 0 ? (
                <div className="p-10 text-center text-sm text-gray-500">
                  No transactions have been recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-5 py-4 font-medium">Reference</th>
                        <th className="px-5 py-4 font-medium">Type</th>
                        <th className="px-5 py-4 font-medium">Initiated by</th>
                        <th className="px-5 py-4 font-medium">Amount</th>
                        <th className="px-5 py-4 font-medium">Status</th>
                        <th className="px-5 py-4 font-medium">Date</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {data.recentTransactions.map((transaction) => (
                        <tr key={transaction.id}>
                          <td className="px-5 py-4 font-medium text-gray-800">
                            {transaction.reference ??
                              transaction.id.slice(0, 8)}
                          </td>

                          <td className="px-5 py-4">
                            <span className="inline-flex items-center gap-2 capitalize text-gray-600">
                              {transaction.transaction_type === "transfer" ? (
                                <ArrowUpRight
                                  size={15}
                                  className="text-blue-600"
                                />
                              ) : (
                                <ArrowDownLeft
                                  size={15}
                                  className="text-green-600"
                                />
                              )}
                              {transaction.transaction_type.replaceAll(
                                "_",
                                " ",
                              )}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-gray-600">
                            {transaction.initiated_by ?? "System"}
                          </td>

                          <td className="px-5 py-4 font-semibold text-gray-900">
                            {formatNaira(transaction.amount_kobo)}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                                transaction.status === "posted"
                                  ? "bg-green-50 text-green-700"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {transaction.status}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-gray-500">
                            {formatDate(transaction.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
