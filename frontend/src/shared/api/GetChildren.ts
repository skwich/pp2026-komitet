import { apiRequest } from "./client";

export interface Child {
  id: string;
  name: string;
}

export async function getMyChildren(): Promise<Child[]> {
  return apiRequest<Child[]>("/api/children/mine/");
}