import { apiRequest } from "./client";

export type Money = string | null;
export type FundraisingStatus = "draft" | "active" | "closed";
export type Confirmation = "pending" | "confirmed" | "rejected";
export type TableTab = "contributions" | "payments";

export type FundraisingSummary = {
  id: number;
  title: string;
  status: FundraisingStatus;
  accrued: Money;
  paid: Money;
  spent: Money;
  remaining: Money;
};

export type TableRow = {
  id: number;
  child_name: string;
  date: string | null;
  confirmation: Confirmation;
  amount: Money;
};

export type FundraisingParticipant = {
  id: string;
  child_name: string;
  accrued: Money;
  paid: Money;
  remaining: Money;
};

export type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export const PAGE_SIZE = 20;

const base = (id: string) => `/api/fundraisings/${encodeURIComponent(id)}`;

export function getFundraising(id: string): Promise<FundraisingSummary> {
  return apiRequest<FundraisingSummary>(`${base(id)}/`);
}

export function getParticipants(
  id: string,
  page = 1,
): Promise<Page<FundraisingParticipant>> {
  const query = new URLSearchParams({ page: String(page) });
  return apiRequest<Page<FundraisingParticipant>>(`${base(id)}/participants/?${query}`);
}

export function getRows(
  id: string,
  tab: TableTab,
  page: number,
): Promise<Page<TableRow>> {
  const query = new URLSearchParams({ page: String(page) });
  return apiRequest<Page<TableRow>>(`${base(id)}/${tab}/?${query}`);
}

export function publishFundraising(
  id: string,
): Promise<{ status: FundraisingStatus }> {
  return apiRequest(`${base(id)}/publish/`, { method: "POST" });
}

export function sendReminders(id: string): Promise<{ sent: number }> {
  return apiRequest(`${base(id)}/remind/`, { method: "POST" });
}
