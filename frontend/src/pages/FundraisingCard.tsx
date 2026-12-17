import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import * as API from "../shared/api/FundraisingCard.ts";
import "../css/FundraisingCardPage.css";

const CONFIRMATION_LABEL: Record<API.Confirmation, string> = {
  pending: "Ожидает",
  confirmed: "Подтверждено",
  rejected: "Отклонено",
};

const fmtMoney = (v: string | null) =>
  v === null
    ? "—"
    : Number(v).toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const fmtDate = (d: string | null) => {
  if (!d) return "—";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}.${m}.${y}`;
};

export default function FundraisingCardPage() {
  const { id = "" } = useParams();

  const [summary, setSummary] = useState<API.FundraisingSummary | null>(null);
  const [tab, setTab] = useState<API.TableTab>("contributions");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<API.TableRow[]>([]);
  const [total, setTotal] = useState(0);
  const [tableLoading, setTableLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const loadSummary = useCallback(
    () =>
      API.getFundraising(id)
        .then(setSummary)
        .catch(() => setError("Не удалось загрузить сбор")),
    [id],
  );

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    let cancelled = false;
    setTableLoading(true);
    API.getRows(id, tab, page)
      .then((d) => {
        if (cancelled) return;
        setRows(d.results);
        setTotal(d.count);
      })
      .catch(() => !cancelled && setError("Не удалось загрузить таблицу"))
      .finally(() => !cancelled && setTableLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, tab, page]);

  const switchTab = (t: API.TableTab) => {
    setTab(t);
    setPage(1);
  };

  const handlePublish = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await API.publishFundraising(id);
      await loadSummary();
      setNotice("Сбор опубликован");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Не удалось опубликовать сбор",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleContributionDecision = async (
    row: API.TableRow,
    confirmation: "confirmed" | "rejected",
  ) => {
    setConfirmingId(row.id);
    setNotice(null);
    try {
      await API.confirmContribution(id, row.id, confirmation);
      setRows((current) => current.map((item) =>
        item.id === row.id ? { ...item, confirmation } : item,
      ));
      await loadSummary();
      setNotice(confirmation === "confirmed" ? "Взнос подтверждён" : "Взнос отклонён");
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : "Не удалось обработать взнос");
    } finally {
      setConfirmingId(null);
    }
  };

  const handleRemind = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const { sent } = await API.sendReminders(id);
      setNotice(`Напоминаний отправлено: ${sent}`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Не удалось отправить напоминания",
      );
    } finally {
      setBusy(false);
    }
  };

  if (error)
    return (
      <p role="alert" className="fc-error">
        {error}
      </p>
    );
  if (!summary) return <p className="fc-loading">Загрузка…</p>;

  const isPublished =
    summary.status === "active" || summary.status === "closed";
  const canSendReminders = summary.status === "active";
  const totalPages = Math.max(1, Math.ceil(total / API.PAGE_SIZE));

  const stats: [string, API.Money][] = [
    ["Начислено", summary.accrued],
    ["Внесено", summary.paid],
    ["Потрачено", summary.spent],
    ["Осталось собрать", summary.remaining],
  ];

  const sections: [string, string][] = [
    ["participants", "Список участников"],
    ["expenses", "Журнал расходов"],
    ["estimate", "Смета сбора"],
    ["report", "Итоговый отчет по сбору"],
  ];

  return (
    <div className="fc-page">
      <nav className="fc-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span className="fc-sep">‹</span>
        <Link to="/fundraisings">Сборы</Link>
        <span className="fc-sep">‹</span>
        <span className="fc-current">{summary.title}</span>
      </nav>

      <section className="fc-card">
        <h1 className="fc-title">Карточка сбора</h1>

        <nav className="fc-sections">
          {sections.map(([path, label]) => (
            <Link key={path} to={`/fundraisings/${id}/${path}`}>
              {label}
            </Link>
          ))}
        </nav>

        <div className="fc-stats">
          {stats.map(([label, value]) => (
            <div className="fc-stat" key={label}>
              <span>{label}</span>
              <strong>{fmtMoney(value)}</strong>
            </div>
          ))}
        </div>

        <div className="fc-actions">
          {notice && (
            <span className="fc-notice" role="status">
              {notice}
            </span>
          )}
          <button
            className="btn-secondary"
            disabled={busy || !canSendReminders}
            onClick={handleRemind}
          >
            Отправить напоминания
          </button>
          <button
            className="btn-primary"
            disabled={busy || isPublished}
            onClick={handlePublish}
          >
            Опубликовать
          </button>
        </div>

        <div className="fc-tabs" role="tablist">
          {(["contributions", "payments"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? "active" : ""}
              onClick={() => switchTab(t)}
            >
              {t === "contributions" ? "Взносы" : "Платежи"}
            </button>
          ))}
        </div>

        <div className="fc-table-wrap">
          <table className="fc-table">
            <thead>
              <tr>
                <th>{tab === "contributions" ? "Ребёнок" : "Статья расходов"}</th>
                <th>Дата</th>
                <th>{tab === "contributions" ? "Подтверждение" : "Источник оплаты"}</th>
                <th>{tab === "contributions" ? "Сумма взноса, ₽" : "Сумма расхода, ₽"}</th>
                <th>Чек</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {tableLoading && (
                <tr>
                  <td colSpan={6} className="fc-empty">
                    Загрузка…
                  </td>
                </tr>
              )}
              {!tableLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="fc-empty">
                    Пока ничего нет
                  </td>
                </tr>
              )}
              {!tableLoading &&
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.child_name}</td>
                    <td>{fmtDate(r.date)}</td>
                    <td>{tab === "contributions" ? CONFIRMATION_LABEL[r.confirmation] : r.payment_source === "treasurer_personal" ? "Личные средства казначея" : "Средства сбора"}</td>
                    <td>{fmtMoney(r.amount)}</td>
                    <td>{r.receipt_url ? <a href={r.receipt_url} target="_blank" rel="noreferrer">Открыть</a> : "—"}</td>
                    <td>
                      {tab === "contributions" && r.confirmation === "pending" ? (
                        <div className="fc-row-actions">
                          <button
                            type="button"
                            disabled={confirmingId !== null || busy}
                            onClick={() => void handleContributionDecision(r, "confirmed")}
                          >
                            {confirmingId === r.id ? "Сохранение…" : "Подтвердить"}
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId !== null || busy}
                            onClick={() => void handleContributionDecision(r, "rejected")}
                          >
                            Отклонить
                          </button>
                        </div>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="fc-pager">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              ‹
            </button>
            <span>
              {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              ›
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
