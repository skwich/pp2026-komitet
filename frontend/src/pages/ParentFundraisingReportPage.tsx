import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getMyChildrenOverview, type ParentChild } from "../shared/api/ParentFinance";
import { getParentFundraisingReport } from "../shared/api/ParentFundraisingReport";
import { useFundraisingReport } from "../shared/hooks/useFundraisingReport";
import "../css/ParentFundraisingReportPage.css";
import { formatDateRu } from "../shared/lib/dateUtils";

const amount = new Intl.NumberFormat("ru-RU", { useGrouping: "min2", maximumFractionDigits: 2 });

function formatAmount(value: string | null) {
  return value === null ? "—" : amount.format(Number(value));
}

function FundraisingSelection() {
  const [children, setChildren] = useState<ParentChild[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getMyChildrenOverview(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setChildren(data.children);
      },
      (failure) => {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "Не удалось загрузить сборы.");
        }
      },
    );
    return () => controller.abort();
  }, []);

  const available = children?.filter((child) => child.fundraisings.length);
  return (
    <>
      <h1>Выберите сбор</h1>
      {error ? <p role="alert">{error}</p> : !available ? (
        <p role="status">Загрузка сборов…</p>
      ) : available.length === 0 ? (
        <p>Пока нет доступных сборов.</p>
      ) : available.map((child) => (
        <section key={child.id} className="parent-report-selection">
          <h2>{child.name}</h2>
          {child.fundraisings.map((item) => (
            <Link key={item.id} to={`/personal-family-account/report/${item.id}`}>
              {item.name}
              <span>{item.status === "closed" ? "Завершён" : "Активный"}</span>
            </Link>
          ))}
        </section>
      ))}
    </>
  );
}

function ParentReport({ id }: { id: string }) {
  const { report, error } = useFundraisingReport(id, getParentFundraisingReport);
  const card = useRef<HTMLDialogElement>(null);

  return (
    <>
      <header className="parent-report-heading">
        <div>
          <h1>Отчет по сбору</h1>
          {report && <p>Сбор: {report.title}</p>}
        </div>
        <div className="parent-report-actions">
          <button type="button" disabled={!report} onClick={() => card.current?.showModal()}>
            Карточка сбора
          </button>
          <Link to="/personal-family-account/report">Выбрать другой сбор</Link>
        </div>
      </header>

      {error ? <p role="alert">{error}</p> : !report ? (
        <p role="status">Загрузка отчёта…</p>
      ) : (
        <>
          <div className="parent-report-balance">
            Остаток сбора
            <strong>{formatAmount(report.totals.cash_balance)}</strong>
          </div>
          <div className="parent-report-expenses">
            <table aria-label="Расходы по сбору">
              <thead>
                <tr>
                  <th scope="col">Статья</th>
                  <th scope="col">Сумма</th>
                  <th scope="col">Чек</th>
                </tr>
              </thead>
              <tbody>
                {report.expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.category}</td>
                    <td>{formatAmount(expense.net_amount)}</td>
                    <td>
                      {expense.receipt_url ? (
                        <a href={expense.receipt_url} target="_blank" rel="noreferrer"
                          aria-label={`Открыть чек — ${expense.category}`}>
                          Открыть
                        </a>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
                {!report.expenses.length && <tr><td colSpan={3}>Расходов пока нет.</td></tr>}
              </tbody>
            </table>
          </div>

          <dialog ref={card} aria-labelledby="parent-report-card-title">
            <h2 id="parent-report-card-title">{report.title}</h2>
            <p>Срок оплаты: {formatDateRu(report.due_date)}</p>
            <p>Собрано: {formatAmount(report.totals.paid)} ₽</p>
            <p>Потрачено: {formatAmount(report.totals.spent)} ₽</p>
            <form method="dialog"><button>Закрыть</button></form>
          </dialog>
        </>
      )}
    </>
  );
}

export default function ParentFundraisingReportPage() {
  const { id } = useParams();

  return (
    <div className="parent-report" lang="ru">
      <nav className="parent-report-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <Link to="/my-children">Мои дети</Link>
        <Link to="/personal-family-account">Персональный счет семьи</Link>
      </nav>
      <main className="parent-report-panel">
        {id ? <ParentReport id={id} /> : <FundraisingSelection />}
      </main>
    </div>
  );
}
