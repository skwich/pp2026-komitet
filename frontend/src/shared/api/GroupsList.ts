import { groupParticipantsApi } from "./GroupEdit";

export interface GroupSummary {
  id: string;
  name: string;
  participantsCount: number;
}

const GROUP_IDS_KEY = "app:group-ids:v1";

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readGroupIds(): string[] {
  try {
    const raw = window.localStorage.getItem(GROUP_IDS_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

function writeGroupIds(ids: string[]): void {
  window.localStorage.setItem(GROUP_IDS_KEY, JSON.stringify(ids));
}

// Временная реализация на localStorage. Страницы работают только через groupsApi,
// поэтому после появления backend достаточно заменить тела методов ниже.
//
// Контракт для backend:
//   getGroups()    -> GET  /api/groups/   -> [{ id, name, participantsCount }]
//   createGroup()  -> POST /api/groups/   -> { id, name, participantsCount }
// В списке только группы текущего пользователя (казначея).
// participantsCount - число детей в группе без «убранных».
// Потом убрать этот комментарий
export const groupsApi = {
  async getGroups(): Promise<GroupSummary[]> {
    const ids = readGroupIds();

    return Promise.all(
      ids.map(async (id) => {
        const group = await groupParticipantsApi.getGroup(id);
        return {
          id,
          name: group.name,
          participantsCount: group.participants.length,
        };
      }),
    );
  },

  async createGroup(): Promise<GroupSummary> {
    const id = createId();
    writeGroupIds([...readGroupIds(), id]);
    return { id, name: "", participantsCount: 0 };
  },
};