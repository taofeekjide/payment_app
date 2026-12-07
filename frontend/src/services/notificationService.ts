import { apiRequest } from "./api.js";

export type NotificationItem = {
  id: string;
  actor_user_id: string | null;
  type: string;
  title: string;
  message: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

export type NotificationsResponse = {
  notifications: NotificationItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  unreadCount: number;
};

export async function getNotifications(
  page = 1,
  limit = 20,
): Promise<NotificationsResponse> {
  return apiRequest<NotificationsResponse>(
    `/notifications?page=${page}&limit=${limit}`,
  );
}

export async function getUnreadCount(): Promise<number> {
  const result = await apiRequest<{ unreadCount: number }>(
    "/notifications/unread-count",
  );

  return result.unreadCount;
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<void> {
  await apiRequest(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiRequest("/notifications/read-all", {
    method: "PATCH",
  });
}
