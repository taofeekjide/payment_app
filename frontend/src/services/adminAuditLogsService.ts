import { apiRequest } from "./api.js";

export type AdminAuditLog = {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  admin_id: string;
  admin_name: string;
  admin_email: string;
};

export type AuditLogsResponse = {
  logs: AdminAuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

type AuditLogParams = {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  targetType?: string;
};

export async function getAdminAuditLogs(
  params: AuditLogParams = {},
): Promise<AuditLogsResponse> {
  const query = new URLSearchParams();

  query.set("page", String(params.page ?? 1));
  query.set("limit", String(params.limit ?? 10));

  if (params.search?.trim()) {
    query.set("search", params.search.trim());
  }

  if (params.action) {
    query.set("action", params.action);
  }

  if (params.targetType) {
    query.set("targetType", params.targetType);
  }

  return apiRequest<AuditLogsResponse>(`/admin/audit-logs?${query.toString()}`);
}
