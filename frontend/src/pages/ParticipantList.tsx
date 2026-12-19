import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";

import * as API from "../shared/api/FundraisingCard";
import { groupsApi, type GroupSummary } from "../shared/api/GroupsList";
import { groupParticipantsApi, type Participant } from "../shared/api/GroupEdit";
import "../css/ParticipantList.css";

function useFundraiserLinks() {
  const { fundraiserId = "" } = useParams();
  const [fundraiserName, setFundraiserName] = useState(`Сбор ${fundraiserId}`);
  const [fundraisingStatus, setFundraisingStatus] = useState<API.FundraisingStatus>("draft");

  useEffect(() => {
    if (!fundraiserId) return;

    let active = true;
    setFundraiserName(`Сбор ${fundraiserId}`);
    API.getFundraising(fundraiserId).then(
      (fundraising) => {
        if (active) {
          setFundraiserName(fundraising.title);
          setFundraisingStatus(fundraising.status);
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [fundraiserId]);

  const fundraiserPath = `/fundraisings/${encodeURIComponent(fundraiserId)}`;
  const participantsPath = `${fundraiserPath}/participants`;

  return {
    fundraiserId,
    fundraiserName,
    fundraisingStatus,
    cardHref: fundraiserPath,
    listHref: participantsPath,
    participantHref: (id: string) =>
      `${participantsPath}/${encodeURIComponent(id)}`,
  };
}

type ParticipantsState =
  | { fundraiserId: string; status: "loading" }
  | { fundraiserId: string; status: "error" }
  | {
      fundraiserId: string;
      status: "loaded";
      data: API.Page<API.FundraisingParticipant>;
    };

function useFundraisingParticipants(
  fundraiserId: string,
  page: number,
  search: string,
  refreshKey: number,
): {
  participants?: API.FundraisingParticipant[];
  count?: number;
  message?: string;
} {
  const [result, setResult] = useState<ParticipantsState | null>(null);

  useEffect(() => {
    if (!fundraiserId) return;

    let active = true;
    setResult({ fundraiserId, status: "loading" });
    API.getParticipants(fundraiserId, page, search).then(
      (data) => {
        if (active) setResult({ fundraiserId, status: "loaded", data });
      },
      () => {
        if (active) setResult({ fundraiserId, status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [fundraiserId, page, search, refreshKey]);

  if (!fundraiserId) return { message: "Не указан идентификатор сбора." };
  if (
    !result ||
    result.fundraiserId !== fundraiserId ||
    result.status === "loading"
  ) {
    return { message: "Загружаем участников…" };
  }
  if (result.status === "error") {
    return { message: "Не удалось загрузить участников." };
  }
  return {
    participants: result.data.results,
    count: result.data.count,
  };
}

interface ParticipantPageLayoutProps {
  title: string;
  fundraiserName: string;
  cardHref: string;
  action?: { href: string; label: string };
  children?: ReactNode;
}

function ParticipantPageLayout({
  title,
  fundraiserName,
  cardHref,
  action,
  children,
}: ParticipantPageLayoutProps) {
  return (
    <div className="participant-page">
      <header className="participant-topbar">
        <nav aria-label="Навигация по разделам">
          <Link to="/section-selection">Главная</Link>
          <span className="participant-chevron" aria-hidden="true" />
          <Link to="/fundraisings">Сборы</Link>
          <span className="participant-chevron" aria-hidden="true" />
          <Link to={cardHref}>{fundraiserName}</Link>
        </nav>
      </header>

      <main className="participant-card">
        <div className="participant-heading">
          <h1>{title}</h1>
          {action && (
            <Link className="participant-action" to={action.href}>
              {action.label}
              <span className="participant-chevron" aria-hidden="true" />
            </Link>
          )}
        </div>
        {children}
      </main>
    </div>
  );
}

function formatMoney(value: string | null): string {
  if (value === null) return "—";
  return Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

function ParticipantList() {
  const {
    fundraiserId,
    fundraiserName,
    fundraisingStatus,
    cardHref,
    participantHref,
  } = useFundraiserLinks();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const { participants, count, message } = useFundraisingParticipants(
    fundraiserId,
    page,
    search,
    refreshKey,
  );

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [groupParticipants, setGroupParticipants] = useState<Participant[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [selectedMembershipIds, setSelectedMembershipIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [addFeedback, setAddFeedback] = useState<{ error: boolean; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    groupsApi.getGroups().then(
      (data) => {
        if (!active) return;
        setGroups(data);
        setSelectedGroupId((current) => current || data[0]?.id || "");
        setGroupsError("");
      },
      (failure) => {
        if (active) setGroupsError(failure instanceof Error ? failure.message : "Не удалось загрузить доступные группы.");
      },
    ).finally(() => {
      if (active) setGroupsLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedGroupId) {
      setGroupParticipants([]);
      setSelectedMembershipIds([]);
      return;
    }

    let active = true;
    setRosterLoading(true);
    setRosterError("");
    setSelectedMembershipIds([]);
    groupParticipantsApi.getGroup(selectedGroupId).then(
      (group) => {
        if (active) setGroupParticipants(group.participants);
      },
      (failure) => {
        if (active) setRosterError(failure instanceof Error ? failure.message : "Не удалось загрузить участников группы.");
      },
    ).finally(() => {
      if (active) setRosterLoading(false);
    });
    return () => { active = false; };
  }, [selectedGroupId]);

  const query = search.trim().toLocaleLowerCase("ru-RU");
  const matches = (participants ?? []).filter(({ child_name }) =>
    child_name.toLocaleLowerCase("ru-RU").includes(query),
  );
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / API.PAGE_SIZE));

  function toggleMembership(id: string, checked: boolean) {
    setSelectedMembershipIds((current) => checked
      ? [...current, id]
      : current.filter((value) => value !== id));
  }

  async function handleAddParticipants() {
    if (!selectedGroupId || selectedMembershipIds.length === 0 || adding) return;
    setAdding(true);
    setAddFeedback(null);
    try {
      const result = await API.addParticipants(fundraiserId, selectedGroupId, selectedMembershipIds);
      setAddFeedback({ error: false, message: result.message });
      setSelectedMembershipIds([]);
      setPage(1);
      setRefreshKey((current) => current + 1);
    } catch (failure) {
      setAddFeedback({
        error: true,
        message: failure instanceof Error ? failure.message : "Не удалось добавить участников.",
      });
    } finally {
      setAdding(false);
    }
  }

  return (
    <ParticipantPageLayout
      title="Список участников"
      fundraiserName={fundraiserName}
      cardHref={cardHref}
      action={{ href: cardHref, label: "Карточка сбора" }}
    >
      {fundraisingStatus !== "closed" && (
        <section className="participant-add-panel" aria-labelledby="participant-add-title">
          <div className="participant-add-heading">
            <h2 id="participant-add-title">Добавить участников из разных групп</h2>
            <p>Выберите одну из групп, где вы назначены казначеем, затем отметьте детей для добавления в этот сбор.</p>
          </div>

          {groupsError && <p className="participant-feedback participant-feedback--error" role="alert">{groupsError}</p>}
          {groupsLoading ? (
            <p role="status">Загрузка доступных групп…</p>
          ) : groups.length === 0 ? (
            <p>Нет доступных групп, в которых вы назначены казначеем.</p>
          ) : (
            <>
              <label className="participant-add-group">
                Группа
                <select value={selectedGroupId} onChange={(event) => setSelectedGroupId(event.target.value)}>
                  {groups.map((group) => (
                    <option key={group.id} value={group.id}>{group.name || `Группа №${group.id}`}</option>
                  ))}
                </select>
              </label>

              <div className="participant-add-roster" aria-label="Участники выбранной группы">
                {rosterLoading ? (
                  <p role="status">Загружаем детей…</p>
                ) : rosterError ? (
                  <p className="participant-feedback participant-feedback--error" role="alert">{rosterError}</p>
                ) : groupParticipants.length === 0 ? (
                  <p>В выбранной группе пока нет участников.</p>
                ) : (
                  groupParticipants.map((participant) => (
                    <label key={participant.id}>
                      <input
                        type="checkbox"
                        checked={selectedMembershipIds.includes(participant.id)}
                        onChange={(event) => toggleMembership(participant.id, event.target.checked)}
                      />
                      <span>{participant.childName}</span>
                    </label>
                  ))
                )}
              </div>

              <div className="participant-add-actions">
                <span>{selectedMembershipIds.length > 0 ? `Выбрано: ${selectedMembershipIds.length}` : "Отметьте одного или нескольких детей"}</span>
                <button
                  type="button"
                  className="participant-add-submit"
                  onClick={() => void handleAddParticipants()}
                  disabled={adding || rosterLoading || !!rosterError || selectedMembershipIds.length === 0}
                >
                  {adding ? "Добавление…" : "Добавить в сбор"}
                </button>
              </div>
            </>
          )}
          {addFeedback && (
            <p className={`participant-feedback ${addFeedback.error ? "participant-feedback--error" : "participant-feedback--success"}`} role={addFeedback.error ? "alert" : "status"}>
              {addFeedback.message}
            </p>
          )}
        </section>
      )}
      {fundraisingStatus === "closed" && (
        <p className="participant-closed-note">Сбор закрыт. Добавление участников недоступно.</p>
      )}

      <div className="participant-filters">
        <label>
          Поиск ребёнка
          <input
            type="search"
            placeholder="Введите имя"
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setPage(1);
            }}
          />
        </label>
      </div>

      <div
        className="participant-table-wrap"
        role="region"
        aria-label="Таблица участников"
        tabIndex={0}
      >
        <table className="participant-table">
          <thead>
            <tr>
              <th scope="col">Ребёнок</th>
              <th scope="col">Начислено</th>
              <th scope="col">Внесено</th>
              <th scope="col">Осталось</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((participant) => (
              <tr key={participant.id}>
                <th scope="row">
                  <Link to={participantHref(participant.id)}>
                    {participant.child_name}
                  </Link>
                </th>
                <td>{formatMoney(participant.accrued)}</td>
                <td>{formatMoney(participant.paid)}</td>
                <td>{formatMoney(participant.remaining)}</td>
              </tr>
            ))}
            {matches.length === 0 && (
              <tr>
                <td colSpan={4}>
                  <span role="status">
                    {message ??
                      (query
                        ? "По вашему запросу ничего не найдено."
                        : "В этом сборе пока нет участников.")}
                  </span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="fc-pager" aria-label="Страницы списка участников">
          <button type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            ‹
          </button>
          <span>
            {page} / {totalPages}
          </span>
          <button type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            ›
          </button>
        </div>
      )}
    </ParticipantPageLayout>
  );
}

export function FundraiserCardPlaceholder() {
  const { fundraiserName, cardHref, listHref } = useFundraiserLinks();

  return (
    <ParticipantPageLayout
      title={fundraiserName}
      fundraiserName={fundraiserName}
      cardHref={cardHref}
      action={{ href: listHref, label: "Список участников" }}
    >
      <p>Карточка сбора в разработке.</p>
    </ParticipantPageLayout>
  );
}

export default ParticipantList;
