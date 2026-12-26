import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { fundraisingsApi } from "../shared/api/Fundraisings";
import type { FundraisingSummary } from "../shared/api/Fundraisings";
import "../css/FundraisingsPage.css";
import { formatDateRu } from "../shared/lib/dateUtils";

const fundraisingTypeLabels = {
  "class-fund": "Фонд класса",
  targeted: "Целевой сбор",
  global: "Глобальный сбор",
} satisfies Record<FundraisingSummary["fundraiserType"], string>;

const fundraisingStatusLabels = {
  draft: "Черновик",
  active: "Идёт сбор",
  closed: "Закрыт",
} satisfies Record<FundraisingSummary["status"], string>;

const formatMoney = (value: string | null) =>
  value === null ? "—" : Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 2 });

type FundraisingsResult =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; fundraisings: FundraisingSummary[] };

function FundraisingsPage() {
  const [result, setResult] = useState<FundraisingsResult>({
    status: "loading",
  });
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fundraisingsApi.list(controller.signal).then(
      (fundraisings) => {
        if (!controller.signal.aborted)
          setResult({ status: "loaded", fundraisings });
      },
      () => {
        if (!controller.signal.aborted) setResult({ status: "error" });
      },
    );
    return () => controller.abort();
  }, []);

  const fundraisings = result.status === "loaded" ? result.fundraisings : [];
  const visibleFundraisings = fundraisings.filter(
    (fundraising) =>
      (!type || fundraising.fundraiserType === type) &&
      (!status || fundraising.status === status),
  );

  let message = "По выбранным фильтрам сборов нет.";
  if (result.status === "loading") message = "Загружаем сборы…";
  else if (result.status === "error") message = "Не удалось загрузить сборы.";
  else if (fundraisings.length === 0) message = "Сборов пока нет.";

  return (
    <div className="fundraisings-page">
      <header className="fundraisings-topbar">
        <nav aria-label="Навигация по разделам">
          <Link to="/section-selection">Главная</Link>
          <span className="fundraisings-back-chevron" aria-hidden="true" />
          <span aria-current="page">Сборы</span>
        </nav>
      </header>

      <main className="fundraisings-card">
        <div className="fundraisings-heading">
          <h1>Сборы</h1>
          <Link className="fundraisings-create" to="/fundraisings/new">
            Создать сбор
          </Link>
        </div>

        <div className="fundraisings-filters">
          <label>
            Тип
            <span className="fundraisings-select">
              <select
                value={type}
                onChange={(event) => setType(event.currentTarget.value)}
              >
                <option value="">Все</option>
                {Object.entries(fundraisingTypeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label>
            Статус
            <span className="fundraisings-select">
              <select
                value={status}
                onChange={(event) => setStatus(event.currentTarget.value)}
              >
                <option value="">Все</option>
                {Object.entries(fundraisingStatusLabels).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </span>
          </label>
        </div>

        <div
          className="fundraisings-table-wrap"
          role="region"
          aria-label="Таблица сборов"
          tabIndex={0}
        >
          <table className="fundraisings-table">
            <thead>
              <tr>
                <th scope="col">Сбор</th>
                <th scope="col">Тип</th>
                <th scope="col">Срок оплаты</th>
                <th scope="col">Статус оплаты</th>
                <th scope="col">Собрано, ₽</th>
                <th scope="col">Потрачено, ₽</th>
                <th scope="col">Остаток, ₽</th>
              </tr>
            </thead>
            <tbody>
              {visibleFundraisings.map((fundraising) => (
                <tr key={fundraising.id}>
                  <th scope="row">
                    <Link
                      to={`/fundraisings/${encodeURIComponent(fundraising.id)}`}
                    >
                      {fundraising.name}
                    </Link>
                  </th>
                  <td>
                    {fundraisingTypeLabels[fundraising.fundraiserType] ??
                      fundraising.fundraiserType}
                  </td>
                  <td>{formatDateRu(fundraising.dueDate)}</td>
                  <td>
                    {fundraisingStatusLabels[fundraising.status] ??
                      fundraising.status}
                  </td>
                  <td>{formatMoney(fundraising.collected)}</td>
                  <td>{formatMoney(fundraising.spent)}</td>
                  <td>{formatMoney(fundraising.balance)}</td>
                </tr>
              ))}
              {visibleFundraisings.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <span role="status">{message}</span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

export default FundraisingsPage;
