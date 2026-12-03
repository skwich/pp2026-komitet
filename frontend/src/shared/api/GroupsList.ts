import { apiRequest } from "./client";

export interface GroupSummary {
  id: string;
  name: string;
  participantsCount: number;
}

export const groupsApi = {
  // Получение групп текущего казначея.
  async getGroups(): Promise<GroupSummary[]> {
    return apiRequest<GroupSummary[]>("/api/groups/");
  },

  // Создание группы.
  async createGroup(): Promise<GroupSummary> {
    return apiRequest<GroupSummary>("/api/groups/", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },
};