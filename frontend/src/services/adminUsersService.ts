import { apiRequest } from "./api";

export type AdminUser = {
  id: string;
  fullName: string;
  email: string;
  role: "customer" | "admin";
  status: "active" | "suspended";
  createdAt: string;
  balanceKobo: string;
  currency: string;
};

export type AdminUserDetails = AdminUser & {
  updatedAt: string;
  walletId: string;
  walletStatus: "active" | "frozen" | "closed" | null;
};

export type UsersResponse = {
  users: AdminUser[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export const adminUsersService = {
  getUsers(page = 1, search = "", limit = 10): Promise<UsersResponse> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      search,
    });

    return apiRequest<UsersResponse>(`/admin/users?${params.toString()}`);
  },

  async getUser(id: string): Promise<AdminUserDetails> {
    const response = await apiRequest<{ user: AdminUserDetails }>(
      `/admin/users/${id}`,
    );

    return response.user;
  },

  async updateStatus(
    id: string,
    status: "active" | "suspended",
  ): Promise<AdminUser> {
    const response = await apiRequest<{ user: AdminUser }>(
      `/admin/users/${id}/status`,
      {
        method: "PATCH",
        body: { status },
      },
    );

    return response.user;
  },
};
