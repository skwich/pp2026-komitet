import { apiRequest } from "./client";
import type { FundraisingParticipant, Money, Page } from "./FundraisingCard";

export type Companions = { adults: number; children: number };
export type PaymentMethod = "cash" | "transfer";

export type ParticipantCard = FundraisingParticipant & {
  group_name: string;
  parents: { id: string; full_name: string; phone: string; has_account: boolean }[];
  companions: Companions;
  permissions: { edit_companions: boolean; record_contribution: boolean; record_refund: boolean };
};

export type Transaction = {
  id: string;
  date: string;
  operation: string;
  confirmation?: "pending" | "confirmed" | "rejected";
  amount: Money;
  payment_method: PaymentMethod | null;
  receipt_url: string | null;
};

export type RefundPreview = {
  quote_id: string;
  fund_balance: Money;
  participant_count: number;
  amount: Money;
};

export function participantCardApi(fundraiserId: string, participantId: string) {
  const path = `/api/fundraisings/${encodeURIComponent(fundraiserId)}/participants/${encodeURIComponent(participantId)}/`;

  return {
    get: (signal: AbortSignal) => apiRequest<ParticipantCard>(path, { signal }),
    transactions: (page: number, signal: AbortSignal) =>
      apiRequest<Page<Transaction>>(`${path}transactions/?page=${page}`, { signal }),
    updateCompanions: (input: Companions) =>
      apiRequest<void>(`${path}companions/`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    recordContribution: (input: FormData) =>
      apiRequest<void>(`${path}contributions/`, { method: "POST", body: input }),
    previewRefund: () => apiRequest<RefundPreview>(`${path}refund-preview/`, { method: "POST", body: JSON.stringify({}) }),
    recordRefund: (quoteId: string) =>
      apiRequest<void>(`${path}refunds/`, {
        method: "POST",
        body: JSON.stringify({ quote_id: quoteId }),
      }),
  };
}
