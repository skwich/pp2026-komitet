import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  getParentFamilyAccount,
  submitParentContribution,
} from "../shared/api/ParentFinance";
import type { ParentFamilyAccount } from "../shared/api/ParentFinance";
import "../css/PersonalFamilyAccountPage.css";

function formatAmount(amount: string) {
  return Number(amount).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

function formatDate(value: string) {
  return value.split("-").reverse().join(".");
}

function today() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function PersonalFamilyAccountPage() {
  const [accountData, setAccountData] = useState<ParentFamilyAccount>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAccount(signal?: AbortSignal) {
    const data = await getParentFamilyAccount(signal);
    if (signal?.aborted) return;
    setAccountData(data);
    setTargetId((current) => current || String(data.targets[0]?.participant_id ?? ""));
    setLoadError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    loadAccount(controller.signal).catch((failure) => {
      if (!controller.signal.aborted) {
        setLoadError(failure instanceof Error ? failure.message : "Не удалось загрузить персональный счёт семьи.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const selectedTarget = useMemo(
    () => accountData?.targets.find((item) => String(item.participant_id) === targetId),
    [accountData, targetId],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTarget) {
      setFormError("Выберите ребёнка и сбор.");
      return;
    }
    if (!selectedFile) {
      setFormError("Прикрепите чек об оплате.");
      return;
    }
    const normalizedAmount = amount.trim().replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(normalizedAmount) || Number(normalizedAmount) <= 0) {
      setFormError("Введите корректную сумму оплаты.");
      return;
    }

    setSaving(true);
    setFormError("");
    setNotice("");
    try {
      await submitParentContribution(selectedTarget.fundraising_id, {
        participantId: selectedTarget.participant_id,
        date,
        amount: normalizedAmount,
        receipt: selectedFile,
      });
      setNotice("Чек отправлен казначею. Взнос появится в учёте после подтверждения.");
      setAmount("");
      setSelectedFile(null);
      setDate(today());
      setUploadOpen(false);
      await loadAccount();
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : "Не удалось отправить чек.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="personal-account-page">
      <header className="personal-account-header">
        <nav className="personal-account-breadcrumbs" aria-label="Навигация">
          <Link to="/section-selection">Главная</Link>
          <span>‹</span>
          <Link to="/my-children">Мои дети</Link>
          <span>‹</span>
          <p>Персональный счёт семьи</p>
        </nav>
      </header>

      <main className="personal-account-main">
        <section className="personal-account-card">
          <div className="personal-account-title-row">
            <h1>Персональный счёт семьи</h1>
            <div className="personal-account-actions">
              <Link className="personal-account-primary-button" to="/personal-family-account/report">
                Отчёт по сбору
              </Link>
            </div>
          </div>

          {loadError && <p role="alert">{loadError}</p>}
          {notice && <p role="status">{notice}</p>}

          <div className="account-statistics">
            <div className="account-stat-card">
              <span>Начислено всего</span>
              <strong>{loading ? "—" : `${formatAmount(accountData?.totalAccrued ?? "0.00")} ₽`}</strong>
            </div>
            <div className="account-stat-card">
              <span>Внесено</span>
              <strong>{loading ? "—" : `${formatAmount(accountData?.paid ?? "0.00")} ₽`}</strong>
            </div>
            <div className="account-stat-card">
              <span>Осталось оплатить</span>
              <strong>{loading ? "—" : `${formatAmount(accountData?.remaining ?? "0.00")} ₽`}</strong>
            </div>
          </div>

          <div className="account-table-wrapper">
            <table className="account-table expenses-table">
              <thead>
                <tr>
                  <th>Сбор и ребёнок</th>
                  <th>Реквизиты для оплаты</th>
                  <th>Начислено, ₽</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={3} className="account-empty-state">Загрузка…</td></tr>
                ) : accountData?.expenses.length ? (
                  accountData.expenses.map((expense) => {
                    // Защита от ответа старой версии API, где payment_details ещё не было.
                    const paymentDetails = expense.payment_details ?? {
                      recipient: "",
                      bank: "",
                      payment_phone: "",
                      payment_url: "",
                    };
                    const hasPaymentDetails = Boolean(
                      paymentDetails.recipient ||
                      paymentDetails.bank ||
                      paymentDetails.payment_phone ||
                      paymentDetails.payment_url
                    );

                    return (
                      <tr key={expense.id}>
                        <td>{expense.name}</td>
                        <td>
                          <div className="payment-requisites">
                            {paymentDetails.recipient && (
                              <span><strong>Получатель:</strong> {paymentDetails.recipient}</span>
                            )}
                            {paymentDetails.bank && (
                              <span><strong>Банк:</strong> {paymentDetails.bank}</span>
                            )}
                            {paymentDetails.payment_phone && (
                              <span><strong>Телефон:</strong> {paymentDetails.payment_phone}</span>
                            )}
                            {paymentDetails.payment_url && (
                              <a href={paymentDetails.payment_url} target="_blank" rel="noreferrer">
                                Открыть ссылку для оплаты
                              </a>
                            )}
                            {!hasPaymentDetails && (
                              <span className="payment-requisites-empty">Реквизиты не указаны</span>
                            )}
                          </div>
                        </td>
                        <td>{formatAmount(expense.amount)}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr><td colSpan={3} className="account-empty-state">Начислений пока нет</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="payment-history-section">
            <div className="payment-history-header">
              <button
                type="button"
                className="payment-history-toggle"
                onClick={() => setHistoryOpen((previous) => !previous)}
                aria-expanded={historyOpen}
              >
                История оплат
                <svg
                  className={`history-chevron ${historyOpen ? "history-chevron-open" : ""}`}
                  width="20" height="20" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                  strokeLinejoin="round" aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                className="personal-account-primary-button upload-receipt-button"
                onClick={() => {
                  setUploadOpen((previous) => !previous);
                  setFormError("");
                }}
                disabled={!accountData?.targets.length || saving}
              >
                Загрузить чек
              </button>
            </div>

            {uploadOpen && (
              <form className="personal-account-upload-form" onSubmit={handleSubmit}>
                <h2>Отправить подтверждение оплаты</h2>
                <label>
                  Ребёнок и сбор
                  <select value={targetId} onChange={(event) => setTargetId(event.target.value)} required>
                    <option value="" disabled>Выберите ребёнка и сбор</option>
                    {accountData?.targets.map((target) => (
                      <option key={target.participant_id} value={String(target.participant_id)}>
                        {target.child_name} — {target.fundraising_name} (остаток {formatAmount(target.remaining)} ₽)
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Дата оплаты
                  <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
                </label>
                <label>
                  Сумма, ₽
                  <input type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Например, 1500.00" required />
                </label>
                <label>
                  Чек (PDF, JPG, PNG или WEBP; до 10 МБ)
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} required />
                </label>
                {selectedFile && <p>Выбран файл: {selectedFile.name}</p>}
                {formError && <p role="alert">{formError}</p>}
                <div>
                  <button type="submit" className="personal-account-primary-button" disabled={saving}>
                    {saving ? "Отправка…" : "Отправить казначею"}
                  </button>
                  <button type="button" onClick={() => setUploadOpen(false)} disabled={saving}>Отмена</button>
                </div>
              </form>
            )}

            {historyOpen && (
              <div className="account-table-wrapper payment-table-wrapper">
                <table className="account-table payment-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Операция / сбор</th>
                      <th>Сумма, ₽</th>
                      <th>Подтверждение</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={5} className="account-empty-state">Загрузка…</td></tr>
                    ) : accountData?.payments.length ? (
                      accountData.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td>{formatDate(payment.date)}</td>
                          <td>
                            {payment.operation} · {payment.status}
                            {payment.receipt_url && <> · <a href={payment.receipt_url} target="_blank" rel="noreferrer">Чек</a></>}
                          </td>
                          <td>{formatAmount(payment.amount)}</td>
                          <td>{payment.confirmation}</td>
                          <td>{payment.confirmation === "Ожидает подтверждения" ? "На проверке" : payment.confirmation === "Отклонён" ? "Нужно связаться с казначеем" : "Учтено"}</td>
                        </tr>
                      ))
                    ) : (
                      <tr><td colSpan={5} className="account-empty-state">История оплат отсутствует</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default PersonalFamilyAccountPage;
