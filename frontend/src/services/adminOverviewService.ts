import { apiRequest } from "./api.js";

export type AdminOverview = {
  total_users: number;
  active_users: number;
  suspended_users: number;
  total_wallets: number;
  total_balance_kobo: string;
  total_transfers: number;
  total_transfer_volume_kobo: string;
};

export type RegistrationStat = {
  month: string;
  registrations: number;
};

export type RecentAdminTransaction = {
  id: string;
  reference: string | null;
  transaction_type: string;
  status: string;
  amount_kobo: string;
  created_at: string;
  initiated_by: string | null;
};

export type AdminOverviewResponse = {
  overview: AdminOverview;
  registrations: RegistrationStat[];
  recentTransactions: RecentAdminTransaction[];
};

export const adminOverviewService = {
  getOverview(): Promise<AdminOverviewResponse> {
    return apiRequest<AdminOverviewResponse>("/admin/overview");
  },
};
