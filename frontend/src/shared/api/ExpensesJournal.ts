
import { apiRequest } from "./client";

export type PaymentSource = "fundraising" | "treasurer_personal";

export type Expense = {
  id: number;
  date: string;
  category: string;
  amount: string;
  source: string;
  description: string;
  refund_amount: string | null;
  payment_source: PaymentSource;
  receipt_url: string | null;
  net_amount: string;
  estimate_item_id: number | null;
  estimate_item_title: string | null;
};

export type ExpensePage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Expense[];
};

export type CreateExpenseInput = {
  date: string;
  category: string;
  amount: string;
  source: string;
  receipt: File | null;
  description: string;
  refund_amount: string;
  payment_source: PaymentSource;
  estimate_item_id: number | null;
};

const base = (fundraisingId: string) =>
  `/api/fundraisings/${encodeURIComponent(fundraisingId)}/expenses/`;

export function getExpenses(
  fundraisingId: string,
  page = 1,
): Promise<ExpensePage> {
  const query = new URLSearchParams({ page: String(page) });

  return apiRequest<ExpensePage>(`${base(fundraisingId)}?${query}`);
}

export function createExpense(
  fundraisingId: string,
  input: CreateExpenseInput,
): Promise<Expense> {
  const body = new FormData();

  body.append("date", input.date);
  body.append("category", input.category);
  body.append("amount", input.amount);
  body.append("source", input.source);
  body.append("description", input.description);
  body.append("payment_source", input.payment_source);
  if (input.estimate_item_id !== null) {
    body.append("estimate_item_id", String(input.estimate_item_id));
  }

  if (input.refund_amount !== "") {
    body.append("refund_amount", input.refund_amount);
  }

  if (input.receipt) {
    body.append("receipt", input.receipt);
  }

  return apiRequest<Expense>(base(fundraisingId), {
    method: "POST",
    body,
  });
}