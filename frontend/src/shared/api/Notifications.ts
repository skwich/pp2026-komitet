import { apiRequest } from "./client";

export type AppNotification = {
  id: number;
  kind: "fundraising_reminder" | "contribution_status";
  title: string;
  message: string;
  fundraising_id: number | null;
  created_at: string;
  read_at: string | null;
};

export function getNotifications(signal?: AbortSignal) {
  return apiRequest<AppNotification[]>("/api/notifications/", { signal });
}

export function markNotificationRead(id: number) {
  return apiRequest<{ id: number; read: boolean }>(`/api/notifications/${id}/read/`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}
