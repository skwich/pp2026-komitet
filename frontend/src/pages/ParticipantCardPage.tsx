import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import editIcon from "../assets/icons/edit.svg";
import { participantCardApi } from "../shared/api/ParticipantCard";
import type { ParticipantCard, RefundPreview, Transaction } from "../shared/api/ParticipantCard";
import type { Page } from "../shared/api/FundraisingCard";
import "../css/ParticipantCardPage.css";

const paymentMethods = { cash: "Наличные", transfer: "Перевод" };
const confirmationLabels = { pending: "Ожидает", confirmed: "Подтверждён", rejected: "Отклонён" };

export default function ParticipantCardPage() {
  const { fundraiserId = "", participantId = "" } = useParams();
  return <ParticipantCardView key={JSON.stringify([fundraiserId, participantId])} {...{ fundraiserId, participantId }} />;
}

function ParticipantCardView({ fundraiserId, participantId }: { fundraiserId: string; participantId: string }) {
  const api = useMemo(() => participantCardApi(fundraiserId, participantId), [fundraiserId, participantId]);
  const [card, setCard] = useState<ParticipantCard>();
  const [cardError, setCardError] = useState(false);
  const [history, setHistory] = useState<{ page: number; data?: Page<Transaction> }>();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string>();
  const [preview, setPreview] = useState<RefundPreview>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();

  useEffect(() => {
    const controller = new AbortController();
    api.get(controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setCard(data);
      setCardError(false);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setCard(undefined);
      setCardError(true);
    });
    return () => controller.abort();
  }, [api, revision]);

  useEffect(() => {
    const controller = new AbortController();
    api.transactions(page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setHistory({ page, data });
    }).catch(() => {
      if (!controller.signal.aborted) setHistory({ page });
    });
    return () => controller.abort();
  }, [api, page, revision]);

  useEffect(() => {
    if (receiptUrl) return () => URL.revokeObjectURL(receiptUrl);
  }, [receiptUrl]);

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setFeedback(undefined);
    try {
      await action();
      if (success) {
        setPreview(undefined);
        setRevision((value) => value + 1);
        setFeedback({ error: false, text: success });
      }
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Не удалось выполнить действие" });
    } finally {
      setBusy(false);
    }
  }

  function saveCompanions(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      await api.updateCompanions({ adults: Number(fields.get("adults")), children: Number(fields.get("children")) });
      setEditing(false);
    }, "Данные о сопровождающих сохранены");
  }

  function saveContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount = String(fields.get("amount")).replace(",", ".");
    if (Number(amount) <= 0) {
      setFeedback({ error: true, text: "Сумма взноса должна быть больше нуля" });
      return;
    }
    fields.set("amount", amount);
    if (!receiptUrl) fields.delete("receipt");
    void run(async () => {
      await api.recordContribution(fields);
      form.reset();
      setReceiptUrl(undefined);
      setPage(1);
    }, "Взнос зафиксирован");
  }

  const permissions = card?.permissions;
  const canEditCompanions = Boolean(card && permissions?.edit_companions);
  const canRecordContribution = Boolean(card && permissions?.record_contribution);
  const canRecordRefund = Boolean(card && permissions?.record_refund);
  const currentHistory = history?.page === page ? history : undefined;
  const transactions = currentHistory?.data;

  return (
    <div className="pc-page">
      <main className="pc-card">
        <header className="pc-header">
          <h1>{card?.child_name ?? "Карточка участника"}</h1>
          <nav aria-label="Навигация по сборам">
            <Link to={`/fundraisings/${encodeURIComponent(fundraiserId)}`}>Карточка сбора <span aria-hidden="true">‹</span></Link>
            <Link to="/fundraisings">Список сборов <span aria-hidden="true">‹</span></Link>
          </nav>
        </header>
        {!card && <p role="status">{cardError ? "Не удалось загрузить карточку участника" : "Загрузка карточки…"}</p>}
        {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}

        <div className="pc-columns">
          <div className="pc-column">
            <section className="pc-panel">
              <h2>Родители</h2>
              <p>Группа: {card?.group_name ?? "—"}</p>
              {card?.parents.length === 0 && <p>Контакты родителей не добавлены</p>}
              {card?.parents.map((parent) => (
                <div className="pc-parent" key={parent.id}>
                  <span>{parent.full_name}</span>
                  <span>{parent.phone}</span>
                  <span>{parent.has_account ? "Кабинет зарегистрирован" : "Кабинета нет"}</span>
                </div>
              ))}
            </section>

            <section className="pc-panel">
              <div className="pc-panel-heading">
                <h2>Сопровождающие</h2>
                <button type="button" className="pc-icon" aria-label="Изменить сопровождающих"
                  disabled={busy || editing || !canEditCompanions} onClick={() => setEditing(true)}>
                  <img src={editIcon} alt="" width={22} height={22} />
                </button>
              </div>
              {editing && canEditCompanions ? (
                <form onSubmit={saveCompanions}>
                  <fieldset disabled={busy}>
                    <label>Взрослые<input name="adults" type="number" min="0" step="1" defaultValue={card?.companions.adults} required /></label>
                    <label>Дети<input name="children" type="number" min="0" step="1" defaultValue={card?.companions.children} required /></label>
                    <button className="pc-primary" type="submit">Сохранить</button>
                    <button type="button" onClick={() => setEditing(false)}>Отмена</button>
                  </fieldset>
                </form>
              ) : (
                <dl className="pc-values">
                  <div><dt>Сопровождающие: родители</dt><dd>{card?.companions.adults ?? "—"}</dd></div>
                  <div><dt>Сопровождающие: дети</dt><dd>{card?.companions.children ?? "—"}</dd></div>
                </dl>
              )}
            </section>

            <dl className="pc-summary">
              <div><dt>Начислено</dt><dd>{card?.accrued ?? "—"}</dd></div>
              <div><dt>Внесено</dt><dd>{card?.paid ?? "—"}</dd></div>
              <div><dt>Долг</dt><dd>{card?.remaining ?? "—"}</dd></div>
            </dl>

            <section className="pc-panel">
              <h2>История взносов</h2>
              <div className="pc-table-wrap" role="region" aria-label="История взносов" tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">Дата</th><th scope="col">Операция</th><th scope="col">Сумма, ₽</th><th scope="col">Способ</th><th scope="col">Подтверждение</th></tr></thead>
                  <tbody>
                    {transactions?.results.map((row) => (
                      <tr key={row.id}>
                        <td>{row.date.split("-").reverse().join(".")}</td>
                        <td>{row.operation}{row.receipt_url && <> · <a href={row.receipt_url} target="_blank" rel="noreferrer">Чек</a></>}</td>
                        <td>{row.amount ?? "—"}</td>
                        <td>{row.payment_method ? paymentMethods[row.payment_method] : "—"}</td>
                        <td>{row.confirmation ? confirmationLabels[row.confirmation] : "—"}</td>
                      </tr>
                    ))}
                    {!transactions?.results.length && (
                      <tr><td colSpan={5}>{!currentHistory ? "Загрузка истории…" : transactions ? "Операций пока нет" : "Не удалось загрузить историю"}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {(page > 1 || transactions?.next) && (
                <nav className="pc-pagination" aria-label="Страницы истории">
                  <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Назад</button>
                  <span>Страница {page}</span>
                  <button type="button" disabled={!transactions?.next} onClick={() => setPage(page + 1)}>Далее</button>
                </nav>
              )}
            </section>
          </div>

          <div className="pc-column">
            <section className="pc-panel">
              <h2 id="pc-contribution-heading">Внести взнос</h2>
              <form onSubmit={saveContribution} aria-labelledby="pc-contribution-heading">
                <fieldset disabled={busy || !canRecordContribution}>
                  <div className="pc-fields">
                    <label>Дата<input name="date" type="date" required /></label>
                    <label>Сумма, ₽<input name="amount" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required /></label>
                  </div>
                  <label>Способ оплаты
                    <select name="payment_method" defaultValue="" required>
                      <option value="" disabled>Наличные/Перевод</option>
                      <option value="cash">Наличные</option>
                      <option value="transfer">Перевод</option>
                    </select>
                  </label>
                  <label>Чек (необязательно)
                    <input name="receipt" type="file" accept="image/*,application/pdf" onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      setReceiptUrl(file ? URL.createObjectURL(file) : undefined);
                    }} />
                  </label>
                  {receiptUrl && <a href={receiptUrl} target="_blank" rel="noreferrer">Открыть чек</a>}
                  <button type="submit" className="pc-primary">Зафиксировать взнос</button>
                </fieldset>
              </form>
            </section>

            <section className="pc-panel">
              <h2>Возврат средств</h2>
              <button type="button" className="pc-calculate" disabled={busy || !canRecordRefund} onClick={() => {
                setPreview(undefined);
                void run(async () => setPreview(await api.previewRefund()));
              }}>Рассчитать возврат средств</button>
              <dl className="pc-values">
                <div><dt>Остаток фонда</dt><dd>{preview?.fund_balance ?? "—"}</dd></div>
                <div><dt>Число участников (с уходящим ребёнком)</dt><dd>{preview?.participant_count ?? "—"}</dd></div>
                <div><dt><strong>Сумма возврата</strong></dt><dd><strong>{preview?.amount ?? "—"}</strong></dd></div>
              </dl>
              <button type="button" className="pc-primary" disabled={busy || !canRecordRefund || !preview?.quote_id || Number(preview.amount) <= 0} onClick={() => {
                if (preview && window.confirm(`Зафиксировать возврат на сумму ${preview.amount} ₽?`)) {
                  void run(async () => {
                    await api.recordRefund(preview.quote_id);
                    setPage(1);
                  }, "Возврат зафиксирован");
                }
              }}>Зафиксировать возврат</button>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
