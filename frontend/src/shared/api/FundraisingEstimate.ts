import { apiRequest } from "./client";
import type { Money } from "./FundraisingCard";

export type EstimateAmounts = {
  planned: Money;
  per_child: Money;
  per_accompanying_adult: Money;
  per_accompanying_child: Money;
};

export const divisionRules = {
  equal_participants: "Поровну между участниками сбора",
  equal_children: "Поровну между детьми",
  by_items: "Между всеми участниками и сопровождающими",
};

export type ExpenseInput = {
  title: string;
  division_rule: keyof typeof divisionRules;
  planned: string;
};

export type EstimateItem = EstimateAmounts & Omit<ExpenseInput, "planned"> & {
  id: number;
};

export type FundraisingEstimate = {
  items: EstimateItem[];
  totals: EstimateAmounts;
};

export type DiscountInput = {
  participant_id: string;
  amount: string;
  reason: string;
};

const base = (id: string) => `/api/fundraisings/${encodeURIComponent(id)}/estimate/`;

export function getEstimate(id: string, signal?: AbortSignal) {
  return apiRequest<FundraisingEstimate>(base(id), { signal });
}

export function addExpense(id: string, input: ExpenseInput) {
  return apiRequest<void>(`${base(id)}items/`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateExpense(id: string, itemId: number, input: ExpenseInput) {
  return apiRequest<void>(`${base(id)}items/${itemId}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteExpense(id: string, itemId: number) {
  return apiRequest<void>(`${base(id)}items/${itemId}/`, { method: "DELETE" });
}

export function applyDiscount(id: string, input: DiscountInput) {
  return apiRequest<void>(`${base(id)}discounts/`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
