import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";

import * as API from "../shared/api/FundraisingCard";
import "../css/ParticipantList.css";

function useFundraiserLinks() {
  const { fundraiserId = "" } = useParams();
  const [fundraiserName, setFundraiserName] = useState(`Сбор ${fundraiserId}`);

  useEffect(() => {
    if (!fundraiserId) return;

    let active = true;
    setFundraiserName(`Сбор ${fundraiserId}`);
    API.getFundraising(fundraiserId).then(
      (fundraising) => {
        if (active) setFundraiserName(fundraising.title);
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
    API.getParticipants(fundraiserId, page).then(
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
  }, [fundraiserId, page]);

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
  const { fundraiserId, fundraiserName, cardHref, participantHref } =
    useFundraiserLinks();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { participants, count, message } = useFundraisingParticipants(
    fundraiserId,
    page,
  );

  const query = search.trim().toLocaleLowerCase("ru-RU");
  const matches = (participants ?? []).filter(({ child_name }) =>
    child_name.toLocaleLowerCase("ru-RU").includes(query),
  );
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / API.PAGE_SIZE));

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
          <button
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            ‹
          </button>
          <span>
            {page} / {totalPages}
          </span>
          <button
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

export function ParticipantCardPlaceholder() {
  const { fundraiserId, fundraiserName, cardHref, listHref } =
    useFundraiserLinks();
  const { participantId = "" } = useParams();
  const { participants, message } = useFundraisingParticipants(fundraiserId, 1);
  const participant = participants?.find(({ id }) => id === participantId);

  return (
    <ParticipantPageLayout
      title={participant?.child_name ?? "Карточка ребёнка"}
      fundraiserName={fundraiserName}
      cardHref={cardHref}
      action={{ href: listHref, label: "Список участников" }}
    >
      <p role="status">
        {message ??
          (participant
            ? "Карточка ребёнка в разработке."
            : "Участник этого сбора не найден.")}
      </p>
    </ParticipantPageLayout>
  );
}

export default ParticipantList;
