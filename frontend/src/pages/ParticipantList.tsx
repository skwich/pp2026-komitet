import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { groupParticipantsApi } from "../shared/api/GroupEdit";
import type { Participant } from "../shared/api/GroupEdit";
import "../css/ParticipantList.css";

type GroupResult =
  | { groupId: string; participants: Participant[] }
  | { groupId: string; error: true };

function useFundraiserLinks() {
  const { fundraiserId = "" } = useParams();
  const [params] = useSearchParams();
  const groupId = params.get("groupId")?.trim() ?? "";
  const query = groupId ? `?${new URLSearchParams({ groupId })}` : "";
  const fundraiserPath = `/fundraisings/${encodeURIComponent(fundraiserId)}`;
  const participantsPath = `${fundraiserPath}/participants`;

  return {
    fundraiserName: `Сбор ${fundraiserId}`,
    groupId,
    cardHref: fundraiserPath + query,
    listHref: participantsPath + query,
    participantHref: (id: string) => `${participantsPath}/${encodeURIComponent(id)}${query}`,
  };
}

function useGroupParticipants(groupId: string) {
  const [result, setResult] = useState<GroupResult | null>(null);

  useEffect(() => {
    if (!groupId) return;

    let active = true;
    groupParticipantsApi.getGroup(groupId).then(
      ({ participants }) => {
        if (active) setResult({ groupId, participants });
      },
      () => {
        if (active) setResult({ groupId, error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [groupId]);

  if (!groupId) return { message: "Группа не указана." };
  if (result?.groupId !== groupId) return { message: "Загружаем участников…" };
  if ("error" in result) return { message: "Не удалось загрузить участников." };
  return { participants: result.participants };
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

function ParticipantList() {
  const { fundraiserName, groupId, cardHref, participantHref } = useFundraiserLinks();
  const { participants, message } = useGroupParticipants(groupId);
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("ru-RU");
  const matches = (participants ?? []).filter(({ childName }) =>
    childName.toLocaleLowerCase("ru-RU").includes(query),
  );
  const emptyMessage = message ?? (participants?.length === 0
    ? "В группе пока нет участников."
    : "По вашему запросу ничего не найдено.");

  return (
    <ParticipantPageLayout
      title="Список участников"
      fundraiserName={fundraiserName}
      cardHref={cardHref}
      action={{ href: cardHref, label: "Карточка сбора" }}
    >
      <div className="participant-filters">
        <label>
          Поиск ребёнка
          <input
            type="search"
            placeholder="Введите имя"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </label>
        <label>
          Остаток долга
          <span className="participant-select">
            <select defaultValue="all">
              <option value="all">Все</option>
              <option value="with-debt" disabled>Есть долг</option>
              <option value="without-debt" disabled>Без долга</option>
            </select>
          </span>
        </label>
      </div>

      <div className="participant-table-wrap" role="region" aria-label="Таблица участников" tabIndex={0}>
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
            {matches.map(({ id, childName }) => (
              <tr key={id}>
                <th scope="row"><Link to={participantHref(id)}>{childName}</Link></th>
                <td>—</td>
                <td>—</td>
                <td>—</td>
              </tr>
            ))}
            {matches.length === 0 && (
              <tr>
                <td colSpan={4}><span role="status">{emptyMessage}</span></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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

export function ParticipantCardPlaceholder() {
  const { participantId } = useParams();
  const { fundraiserName, groupId, cardHref, listHref } = useFundraiserLinks();
  const { participants, message } = useGroupParticipants(groupId);
  const participant = participants?.find(({ id }) => id === participantId);

  return (
    <ParticipantPageLayout
      title={participant?.childName ?? "Карточка ребёнка"}
      fundraiserName={fundraiserName}
      cardHref={cardHref}
      action={{ href: listHref, label: "Список участников" }}
    >
      <p role="status">
        {message ?? (participant ? "Карточка ребёнка в разработке." : "Ребёнок в этой группе не найден.")}
      </p>
    </ParticipantPageLayout>
  );
}

export default ParticipantList;
