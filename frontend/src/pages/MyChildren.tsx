import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getMyChildrenOverview } from "../shared/api/ParentFinance";
import type { ParentChildrenOverview, ParentChild } from "../shared/api/ParentFinance";
import "../css/MyChildren.css";

const statusLabels = {
  active: "Активный",
  closed: "Завершён",
} satisfies Record<"active" | "closed", string>;

function formatMoney(value: string) {
  return Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

function formatDate(value: string) {
  return value.split("-").reverse().join(".");
}

function MyChildrenPage() {
  const [data, setData] = useState<ParentChildrenOverview>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [childId, setChildId] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "closed">("all");

  useEffect(() => {
    const controller = new AbortController();
    getMyChildrenOverview(controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setChildId((current) => current || result.children[0]?.id || "");
        setError("");
      },
      (failure) => {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "Не удалось загрузить данные о детях.");
        }
      },
    ).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const child: ParentChild | undefined = data?.children.find((item) => item.id === childId);
  const collections = useMemo(
    () => (child?.fundraisings ?? []).filter((item) => status === "all" || item.status === status),
    [child, status],
  );

  return (
    <div className="my-children" lang="ru">
      <nav className="my-children__breadcrumbs" aria-label="Навигационная цепочка">
        <Link to="/section-selection">Главная</Link>
        <span className="my-children__chevron my-children__chevron--back" aria-hidden="true" />
        <span aria-current="page">Мои дети</span>
      </nav>

      <main className="my-children__panel">
        <header className="my-children__header">
          <h1>Мои дети</h1>
          <Link className="my-children__account" to="/personal-family-account">
            Персональный счёт семьи
            <span className="my-children__chevron" aria-hidden="true" />
          </Link>
        </header>

        <div className="my-children__total">
          <span>Общий долг</span>
          <strong>{data ? formatMoney(data.total_remaining) : "—"} ₽</strong>
        </div>

        {error && <p role="alert">{error}</p>}
        {loading ? <p role="status">Загрузка данных…</p> : data?.children.length ? (
          <>
            <div className="my-children__filters">
              <label>
                Ребёнок
                <select value={childId} onChange={(event) => setChildId(event.target.value)}>
                  {data.children.map(({ id, name }) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                Сборы
                <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
                  <option value="all">Все</option>
                  <option value="active">Активные</option>
                  <option value="closed">Завершённые</option>
                </select>
              </label>
            </div>

            {child && (
              <section aria-labelledby="my-children-child-name">
                <div className="my-children__summary">
                  <h2 id="my-children-child-name">{child.name}</h2>
                  <p>Долг по ребёнку: {formatMoney(child.remaining)} ₽</p>
                </div>

                <div className="my-children__table-scroll">
                  <table aria-labelledby="my-children-child-name">
                    <colgroup>
                      <col style={{ width: "18.2%" }} />
                      <col style={{ width: "13.2%" }} />
                      <col style={{ width: "17.6%" }} />
                      <col style={{ width: "14.8%" }} />
                      <col style={{ width: "17.1%" }} />
                      <col />
                    </colgroup>
                    <thead>
                      <tr>
                        <th scope="col">Сбор</th>
                        <th scope="col">Статус</th>
                        <th scope="col">Срок оплаты</th>
                        <th scope="col">Начислено</th>
                        <th scope="col">Внесено</th>
                        <th scope="col">Осталось</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collections.map((collection) => (
                        <tr key={collection.id}>
                          <td>
                            <Link to={`/personal-family-account/report/${collection.id}`}>
                              {collection.name}
                            </Link>
                          </td>
                          <td>{statusLabels[collection.status]}</td>
                          <td>{formatDate(collection.due_date)}</td>
                          <td>{formatMoney(collection.accrued)}</td>
                          <td>{formatMoney(collection.paid)}</td>
                          <td>{formatMoney(collection.remaining)}</td>
                        </tr>
                      ))}
                      {collections.length === 0 && (
                        <tr><td colSpan={6}>Сборов с таким статусом нет</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        ) : (
          <p>К вашей учётной записи пока не привязаны дети.</p>
        )}
      </main>
    </div>
  );
}

export default MyChildrenPage;
