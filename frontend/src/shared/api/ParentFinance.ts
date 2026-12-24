import { apiRequest } from "./client";

export type ParentFundraising = {
  id: string;
  name: string;
  status: "active" | "closed";
  due_date: string;
  accrued: string;
  paid: string;
  remaining: string;
};

export type ParentChild = {
  id: string;
  name: string;
  accrued: string;
  paid: string;
  remaining: string;
  fundraisings: ParentFundraising[];
};

export type ParentChildrenOverview = {
  total_remaining: string;
  children: ParentChild[];
};

export type ParentContributionTarget = {
  id: string;
  participant_id: number;
  child_id: string;
  child_name: string;
  fundraising_id: number;
  fundraising_name: string;
  status: "active" | "closed";
  is_participating: boolean;
  due_date: string;
  accrued: string;
  paid: string;
  remaining: string;
};

export type FamilyPaymentDetails = {
  recipient: string;
  bank: string;
  payment_phone: string;
  payment_url: string;
};

export type FamilyExpense = {
  id: string;
  name: string;
  amount: string;
  // Необязательное поле оставлено для совместимости со старой версией backend.
  payment_details?: FamilyPaymentDetails | null;
};

export type FamilyPayment = {
  id: string;
  date: string;
  amount: string;
  confirmation: string;
  status: string;
  operation: string;
  receipt_url: string | null;
};

export type ParentFamilyAccount = {
  totalAccrued: string;
  paid: string;
  remaining: string;
  expenses: FamilyExpense[];
  payments: FamilyPayment[];
  targets: ParentContributionTarget[];
  children: ParentChild[];
};

export function getMyChildrenOverview(signal?: AbortSignal) {
  return apiRequest<ParentChildrenOverview>("/api/children/mine/overview/", { signal });
}

export function getParentFamilyAccount(signal?: AbortSignal) {
  return apiRequest<ParentFamilyAccount>("/api/children/mine/account/", { signal });
}

export function submitParentContribution(
  fundraisingId: number,
  input: { participantId: number; date: string; amount: string; receipt: File },
) {
  const body = new FormData();
  body.append("participant_id", String(input.participantId));
  body.append("date", input.date);
  body.append("amount", input.amount);
  body.append("payment_method", "transfer");
  body.append("receipt", input.receipt);
  return apiRequest<{ id: number; confirmation: "pending"; message: string }>(
    `/api/fundraisings/${fundraisingId}/parent-contributions/`,
    { method: "POST", body },
  );
}
