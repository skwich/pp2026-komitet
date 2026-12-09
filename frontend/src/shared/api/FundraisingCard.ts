import { apiRequest } from "./client";

export type Money = string; // "15678.00", деньги с бэка приходят строками
export type FundraisingStatus = "draft" | "published";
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
  date: string | null; // "YYYY-MM-DD"
  confirmation: Confirmation;
  amount: Money;
};

export type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export const PAGE_SIZE = 20; // должен совпадать с page_size на бэке

const base = (id: string) => `/api/fundraisings/${encodeURIComponent(id)}`;

export function getFundraising(id: string): Promise<FundraisingSummary> {
  return apiRequest<FundraisingSummary>(`${base(id)}/`);
}

export function getRows(
  id: string,
  tab: TableTab,
  page: number
): Promise<Page<TableRow>> {
  const query = new URLSearchParams({ page: String(page) });
  return apiRequest<Page<TableRow>>(`${base(id)}/${tab}/?${query}`);
}

export function publishFundraising(
  id: string
): Promise<{ status: FundraisingStatus }> {
  return apiRequest(`${base(id)}/publish/`, { method: "POST" });
}

export function sendReminders(id: string): Promise<{ sent: number }> {
  return apiRequest(`${base(id)}/remind/`, { method: "POST" });
}