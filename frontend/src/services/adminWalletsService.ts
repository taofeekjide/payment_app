import { apiRequest } from "./api.js";

export type AdminWallet = {
  id: string;
  user_id: string;
  balance_kobo: string;
  currency: string;
  status: "active" | "frozen" | "closed";
  created_at: string;
  full_name: string;
  email: string;
};

export type WalletTransaction = {
  id: string;
  reference: string;
  transaction_type: string;
  status: string;
  amount_kobo: string;
  description: string | null;
  created_at: string;
  wallet_direction: "debit" | "credit" | "other";
  other_party: string | null;
};

export type WalletDetails = AdminWallet & {
  role: string;
  user_status: string;
  user_created_at: string;
};

export type WalletsResponse = {
  wallets: AdminWallet[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type WalletDetailsResponse = {
  wallet: WalletDetails;
  transactions: WalletTransaction[];
};

export async function getAdminWallets(
  params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  } = {},
) {
  const query = new URLSearchParams();

  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.search) query.set("search", params.search);
  if (params.status) query.set("status", params.status);

  return apiRequest<WalletsResponse>(`/admin/wallets?${query.toString()}`);
}

export async function getAdminWalletDetails(id: string) {
  return apiRequest<WalletDetailsResponse>(`/admin/wallets/${id}`);
}

export async function updateAdminWalletStatus(
  id: string,
  status: "active" | "frozen",
) {
  return apiRequest<{
    message: string;
    wallet: {
      id: string;
      status: string;
      balance_kobo: string;
      currency: string;
    };
  }>(`/admin/wallets/${id}/status`, {
    method: "PATCH",
    body: { status },
  });
}
