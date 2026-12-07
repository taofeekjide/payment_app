import { apiRequest } from "./api.js";

export type TransactionStats = {
  total_transactions: number;
  successful_transactions: number;
  pending_transactions: number;
  unsuccessful_transactions: number;
  total_transaction_volume_kobo: string;
};

export type TransactionBreakdown = {
  transaction_type: string;
  status: string;
  transaction_count: number;
  volume_kobo: string;
};

export type DailyTransaction = {
  date: string;
  transaction_count: number;
  volume_kobo: string;
};

export type CustomerStats = {
  total_customers: number;
  active_customers: number;
  suspended_customers: number;
};

export type WalletStats = {
  total_wallets: number;
  active_wallets: number;
  frozen_wallets: number;
  closed_wallets: number;
  total_wallet_balance_kobo: string;
};

export type DailyRegistration = {
  date: string;
  registrations: number;
};

export type AdminReports = {
  transactions: TransactionStats;
  transactionBreakdown: TransactionBreakdown[];
  dailyTransactions: DailyTransaction[];
  customers: CustomerStats;
  wallets: WalletStats;
  dailyRegistrations: DailyRegistration[];
};

export async function getAdminReports(): Promise<{ reports: AdminReports }> {
  return apiRequest<{ reports: AdminReports }>("/admin/reports");
}
