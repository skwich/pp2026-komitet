export interface ParentContact {
  id: string;
  fullName: string;
  phone: string;
  cabinetUrl: string;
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

const STORAGE_PREFIX = "app:group-participants:v1:";

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function emptyGroup(): GroupData {
  return { name: "", participants: [] };
}

function storageKey(groupId: string): string {
  return `${STORAGE_PREFIX}${groupId}`;
}

function readGroup(groupId: string): GroupData {
  if (typeof window === "undefined") return emptyGroup();

  try {
    const raw = window.localStorage.getItem(storageKey(groupId));
    if (!raw) return emptyGroup();

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !Array.isArray((parsed as GroupData).participants)
    ) {
      return emptyGroup();
    }

    return {
      name: typeof (parsed as GroupData).name === "string" ? (parsed as GroupData).name : "",
      participants: (parsed as GroupData).participants,
    };
  } catch {
    return emptyGroup();
  }
}

function writeGroup(groupId: string, data: GroupData): void {
  window.localStorage.setItem(storageKey(groupId), JSON.stringify(data));
}

function makeParticipant(input: ParticipantInput): Participant {
  return {
    id: createId(),
    childName: input.childName,
    parents: input.parents.map((parent) => ({ ...parent, id: createId() })),
  };
}

// Временная реализация на localStorage. Компонент страницы работает через этот API,
// поэтому после появления backend достаточно заменить реализацию методов ниже.
export const groupParticipantsApi = {
  async getGroup(groupId: string): Promise<GroupData> {
    return readGroup(groupId);
  },

  async updateGroupName(groupId: string, name: string): Promise<void> {
    const group = readGroup(groupId);
    writeGroup(groupId, { ...group, name });
  },

  async createParticipant(groupId: string, input: ParticipantInput): Promise<Participant> {
    const group = readGroup(groupId);
    const participant = makeParticipant(input);
    writeGroup(groupId, {
      ...group,
      participants: [...group.participants, participant],
    });
    return participant;
  },

  async updateParticipant(groupId: string, participantId: string, input: ParticipantInput): Promise<void> {
    const group = readGroup(groupId);
    const exists = group.participants.some((item) => item.id === participantId);
    if (!exists) throw new Error("Участник не найден.");

    writeGroup(groupId, {
      ...group,
      participants: group.participants.map((item) =>
        item.id === participantId
          ? { ...makeParticipant(input), id: participantId }
          : item,
      ),
    });
  },

  async deleteParticipant(groupId: string, participantId: string): Promise<void> {
    const group = readGroup(groupId);
    writeGroup(groupId, {
      ...group,
      participants: group.participants.filter((item) => item.id !== participantId),
    });
  },

  async importParticipants(groupId: string, inputs: ParticipantInput[]): Promise<void> {
    const group = readGroup(groupId);
    const imported = inputs.map(makeParticipant);
    writeGroup(groupId, {
      ...group,
      participants: [...group.participants, ...imported],
    });
  },
};
