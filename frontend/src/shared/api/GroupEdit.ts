import { apiRequest } from "./client";

export interface ParentContact {
  id: string;
  fullName: string;
  phone: string;
}

export interface Participant {
  id: string;
  childName: string;
  parents: ParentContact[];
}

export interface GroupData {
  name: string;
  participants: Participant[];
}

export type ParentContactInput = Omit<ParentContact, "id">;

export interface ParticipantInput {
  childName: string;
  parents: ParentContactInput[];
}

function groupUrl(groupId: string): string {
  return `/api/groups/${encodeURIComponent(groupId)}`;
}

export const groupParticipantsApi = {
  // Получение группы и её участников.
  async getGroup(groupId: string): Promise<GroupData> {
    return apiRequest<GroupData>(`${groupUrl(groupId)}/`);
  },

  // Переименование группы.
  async updateGroupName(
    groupId: string,
    name: string,
  ): Promise<void> {
    await apiRequest<GroupData>(`${groupUrl(groupId)}/`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  },

  // Добавление ребёнка и контактов родителей.
  async createParticipant(
    groupId: string,
    input: ParticipantInput,
  ): Promise<Participant> {
    return apiRequest<Participant>(
      `${groupUrl(groupId)}/participants/`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  // Изменение ФИО ребёнка и контактов родителей.
  async updateParticipant(
    groupId: string,
    participantId: string,
    input: ParticipantInput,
  ): Promise<void> {
    await apiRequest<Participant>(
      `${groupUrl(groupId)}/participants/${encodeURIComponent(participantId)}/`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },

  // Удаление участия ребёнка в группе.
  async deleteParticipant(
    groupId: string,
    participantId: string,
  ): Promise<void> {
    await apiRequest<void>(
      `${groupUrl(groupId)}/participants/${encodeURIComponent(participantId)}/`,
      {
        method: "DELETE",
      },
    );
  },

  // Импорт участников из Excel.
  async importParticipants(
    groupId: string,
    participants: ParticipantInput[],
  ): Promise<void> {
    await apiRequest<{ message: string; created: number; updated: number }>(
      `${groupUrl(groupId)}/participants/import/`,
      {
        method: "POST",
        body: JSON.stringify(participants),
      },
    );
  },
};