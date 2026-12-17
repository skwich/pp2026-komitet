import { apiRequest } from "./client";
import type { Money } from "./FundraisingCard";

export type ReportParticipant = {
  id: string;
  child_name: string;
  group_name: string;
  accrued: Money;
  paid: Money;
  remaining: Money;
  is_participating: boolean;
  discount: Money;
};

export type ReportExpense = {
  id: number;
  date: string;
  category: string;
  amount: Money;
  refund_amount: Money;
  net_amount: Money;
  payment_source: "fundraising" | "treasurer_personal";
  source_label: string;
  receipt_url: string | null;
};

export type FundraisingReport = {
  id: string;
  title: string;
  status: "draft" | "active" | "closed";
  due_date: string;
  calculation_basis: "estimate" | "actual-expenses";
  payment_mode: "before-purchases" | "reimbursement";
  totals: {
    accrued: Money;
    paid: Money;
    remaining: Money;
    spent: Money;
    cash_balance: Money;
    treasurer_personal_expenses: Money;
  };
  participants: ReportParticipant[];
  expenses: ReportExpense[];
};

export function getFundraisingReport(id: string, signal?: AbortSignal) {
  return apiRequest<FundraisingReport>(
    `/api/fundraisings/${encodeURIComponent(id)}/report/`,
    { signal },
  );
}
