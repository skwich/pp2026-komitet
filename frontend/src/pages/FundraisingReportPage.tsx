import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getFundraisingReport } from "../shared/api/FundraisingReport";
import type { FundraisingReport } from "../shared/api/FundraisingReport";

const money = (value: string | null) =>
  value === null ? "—" : `${Number(value).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽`;

const date = (value: string) => value.split("-").reverse().join(".");

const statusLabels = {
  draft: "Черновик",
  active: "Идёт сбор",
  closed: "Закрыт",
} satisfies Record<FundraisingReport["status"], string>;

export default function FundraisingReportPage() {
  const { id = "" } = useParams();
  const [report, setReport] = useState<FundraisingReport>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getFundraisingReport(id, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setReport(data);
          setError("");
        }
      },
      (failure) => {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "Не удалось загрузить отчёт.");
        }
      },
    );
    return () => controller.abort();
  }, [id]);

  if (error) return <main className="fc-page"><p role="alert">{error}</p></main>;
  if (!report) return <main className="fc-page"><p role="status">Загрузка отчёта…</p></main>;

  const total = report.totals;
  return (
    <main className="fc-page">
      <nav className="fc-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span className="fc-sep">‹</span>
        <Link to="/fundraisings">Сборы</Link>
        <span className="fc-sep">‹</span>
        <Link to={`/fundraisings/${id}`}>{report.title}</Link>
        <span className="fc-sep">‹</span>
        <span>Итоговый отчёт</span>
      </nav>

      <section className="fc-card">
        <h1 className="fc-title">Итоговый отчёт по сбору</h1>
        <p><strong>{report.title}</strong></p>
        <p>Статус: {statusLabels[report.status]} · Срок оплаты: {date(report.due_date)}</p>
        <div className="fc-stats">
          <div className="fc-stat"><span>Начислено</span><strong>{money(total.accrued)}</strong></div>
          <div className="fc-stat"><span>Внесено</span><strong>{money(total.paid)}</strong></div>
          <div className="fc-stat"><span>Осталось собрать</span><strong>{money(total.remaining)}</strong></div>
          <div className="fc-stat"><span>Потрачено</span><strong>{money(total.spent)}</strong></div>
          <div className="fc-stat"><span>Остаток средств сбора</span><strong>{money(total.cash_balance)}</strong></div>
          <div className="fc-stat"><span>Оплачено казначеем лично</span><strong>{money(total.treasurer_personal_expenses)}</strong></div>
        </div>

        <h2>Участники</h2>
        <div className="fc-table-wrap">
          <table className="fc-table">
            <thead><tr><th>Ребёнок</th><th>Группа</th><th>Статус</th><th>Начислено</th><th>Внесено</th><th>Осталось</th><th>Скидка</th></tr></thead>
            <tbody>
              {report.participants.map((participant) => (
                <tr key={participant.id}>
                  <td>{participant.child_name}</td>
                  <td>{participant.group_name || "—"}</td>
                  <td>{participant.is_participating ? "Участвует" : "Расчёт завершён"}</td>
                  <td>{money(participant.accrued)}</td>
                  <td>{money(participant.paid)}</td>
                  <td>{money(participant.remaining)}</td>
                  <td>{money(participant.discount)}</td>
                </tr>
              ))}
              {report.participants.length === 0 && <tr><td colSpan={7}>Участников нет.</td></tr>}
            </tbody>
          </table>
        </div>

        <h2>Фактические расходы</h2>
        <div className="fc-table-wrap">
          <table className="fc-table">
            <thead><tr><th>Дата</th><th>Статья</th><th>Оплата</th><th>Покупка</th><th>Возврат</th><th>Итого</th><th>Чек</th></tr></thead>
            <tbody>
              {report.expenses.map((expense) => (
                <tr key={expense.id}>
                  <td>{date(expense.date)}</td>
                  <td>{expense.category}</td>
                  <td>{expense.source_label}</td>
                  <td>{money(expense.amount)}</td>
                  <td>{money(expense.refund_amount)}</td>
                  <td>{money(expense.net_amount)}</td>
                  <td>{expense.receipt_url ? <a href={expense.receipt_url} target="_blank" rel="noreferrer">Открыть</a> : "—"}</td>
                </tr>
              ))}
              {report.expenses.length === 0 && <tr><td colSpan={7}>Расходов пока нет.</td></tr>}
            </tbody>
          </table>
        </div>
        <p><Link to={`/fundraisings/${id}`}>Вернуться в карточку сбора</Link></p>
      </section>
    </main>
  );
}
