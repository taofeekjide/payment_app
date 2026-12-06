import { apiRequest } from "./api.js";

export type AdminTransaction = {
  id: string;
  reference: string | null;
  transaction_type: string;
  status: string;
  amount_kobo: string;
  description: string | null;
  created_at: string;
  initiated_by: string | null;
  initiator_email: string | null;
  sender_name: string | null;
  sender_email: string | null;
  recipient_name: string | null;
  recipient_email: string | null;
};

export type TransactionFilters = {
  page?: number;
  limit?: number;
  search?: string;
  type?: string;
  status?: string;
  from?: string;
  to?: string;
};

export type TransactionsResponse = {
  transactions: AdminTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type LedgerEntry = {
  id: string;
  entry_type: string;
  amount_kobo: string;
  created_at: string;
  account_type: string;
  currency: string;
  account_owner: string | null;
};

export type TransactionDetailsResponse = {
  transaction: AdminTransaction & {
    initiated_by_user_id: string | null;
  };
  entries: LedgerEntry[];
};

function buildQuery(filters: TransactionFilters) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  });

  return params.toString();
}

export const adminTransactionsService = {
  getTransactions(
    filters: TransactionFilters = {},
  ): Promise<TransactionsResponse> {
    const query = buildQuery(filters);

    return apiRequest<TransactionsResponse>(
      `/admin/transactions${query ? `?${query}` : ""}`,
    );
  },

  getTransaction(id: string): Promise<TransactionDetailsResponse> {
    return apiRequest<TransactionDetailsResponse>(`/admin/transactions/${id}`);
  },
};
