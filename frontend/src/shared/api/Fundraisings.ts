import { apiRequest } from "./client";

const fundraisingsPath = "/api/fundraisings/";

export interface CreateFundraisingInput {
  name: string;
  dueDate: string;

  fundraiserType: "class-fund" | "targeted" | "global";

  paymentMode: "before-purchases" | "reimbursement";

  groupIds: string[];
  participantIds: string[];

  recipient: string;
  paymentUrl: string;
  paymentPhone: string;
  bank: string;
}

export interface FundraisingSummary {
  id: string;
  name: string;
  dueDate: string;
  fundraiserType: "class-fund" | "targeted" | "global";
  status: "draft" | "active" | "closed";
  collected: number | null;
  spent: number | null;
  balance: number | null;
}

export const fundraisingsApi = {
  async list(signal?: AbortSignal): Promise<FundraisingSummary[]> {
    const fundraisings = await apiRequest<FundraisingSummary[]>(fundraisingsPath, { signal });
    if (!Array.isArray(fundraisings)) {
      throw new Error("Сервер вернул некорректный список сборов.");
    }
    return fundraisings;
  },

  create(input: CreateFundraisingInput): Promise<void> {
    return apiRequest<void>(fundraisingsPath, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
