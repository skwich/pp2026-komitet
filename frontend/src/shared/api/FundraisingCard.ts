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
  payment_source?: "fundraising" | "treasurer_personal";
  receipt_url?: string | null;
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
  search = "",
): Promise<Page<FundraisingParticipant>> {
  const query = new URLSearchParams({ page: String(page) });
  if (search.trim()) query.set("search", search.trim());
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

export type AddParticipantsResponse = {
  added: number;
  skipped: number;
  message: string;
};

export function addParticipants(
  id: string,
  groupId: string,
  participantIds: string[],
): Promise<AddParticipantsResponse> {
  return apiRequest<AddParticipantsResponse>(`${base(id)}/participants/`, {
    method: "POST",
    body: JSON.stringify({
      groupIds: [Number(groupId)],
      participantIds: participantIds.map(Number),
    }),
  });
}


export function confirmContribution(
  id: string,
  contributionId: number,
  confirmation: "confirmed" | "rejected",
): Promise<{ id: number; confirmation: Confirmation }> {
  return apiRequest(`${base(id)}/contributions/${contributionId}/confirmation/`, {
    method: "PATCH",
    body: JSON.stringify({ confirmation }),
  });
}

export function publishFundraising(
  id: string,
): Promise<{ status: FundraisingStatus }> {
  return apiRequest(`${base(id)}/publish/`, { method: "POST" });
}

export function sendReminders(id: string): Promise<{ sent: number }> {
  return apiRequest(`${base(id)}/remind/`, { method: "POST" });
}
