import { apiRequest } from "./client";

export interface CreateFundraisingInput {
  name: string;
  dueDate: string;
  fundraiserType: string;
  paymentMode: string;
  participantIds: string[];
  recipient: string;
  paymentUrl: string;
  paymentPhone: string;
  bank: string;
}

export const fundraisingsApi = {
  create(input: CreateFundraisingInput): Promise<void> {
    return apiRequest<void>("/api/fundraisings/", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
