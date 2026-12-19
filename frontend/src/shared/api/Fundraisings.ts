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
  publishImmediately: boolean;
}

export interface FundraisingSummary {
  id: string;
  name: string;
  dueDate: string;
  fundraiserType: "class-fund" | "targeted" | "global";
  status: "draft" | "active" | "closed";
  collected: string | null;
  spent: string | null;
  balance: string | null;
}

export const fundraisingsApi = {
  async list(signal?: AbortSignal): Promise<FundraisingSummary[]> {
    const fundraisings = await apiRequest<FundraisingSummary[]>(fundraisingsPath, { signal });
    if (!Array.isArray(fundraisings)) {
      throw new Error("Сервер вернул некорректный список сборов.");
    }
    return fundraisings;
  },

  create(input: CreateFundraisingInput): Promise<FundraisingSummary> {
    return apiRequest<FundraisingSummary>(fundraisingsPath, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
