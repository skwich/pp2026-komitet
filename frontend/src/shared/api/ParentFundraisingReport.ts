import { apiRequest } from "./client";
import type { Money } from "./FundraisingCard";

export type ParentFundraisingReport = {
  id: string;
  title: string;
  due_date: string;
  totals: {
    paid: Money;
    spent: Money;
    cash_balance: Money;
  };
  expenses: {
    id: number;
    category: string;
    net_amount: Money;
    receipt_url: string | null;
  }[];
};

export function getParentFundraisingReport(id: string, signal?: AbortSignal) {
  return apiRequest<ParentFundraisingReport>(
    `/api/fundraisings/${encodeURIComponent(id)}/parent-report/`,
    { signal },
  );
}
