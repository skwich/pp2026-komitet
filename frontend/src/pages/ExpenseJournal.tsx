
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import * as API from "../shared/api/ExpensesJournal";
import * as FundraisingAPI from "../shared/api/FundraisingCard";
import * as EstimateAPI from "../shared/api/FundraisingEstimate";
import { RussianDateInput } from "../shared/components/RussianDateInput";
import { formatDateRu, parseRuDate } from "../shared/lib/dateUtils";
import "../css/ExpenseJournal.css";

type PaymentSource = "fundraising" | "treasurer_personal";

type ExpenseForm = {
  date: string;
  category: string;
  amount: string;
  description: string;
  refund_amount: string;
  payment_source: PaymentSource;
  receipt: File | null;
  estimate_item_id: string;
};

const initialForm: ExpenseForm = {
  date: "",
  category: "",
  amount: "",
  description: "",
  refund_amount: "",
  payment_source: "fundraising",
  receipt: null,
  estimate_item_id: "",
};

const paymentSourceLabels: Record<PaymentSource, string> = {
  fundraising: "Средства сбора",
  treasurer_personal: "Личные средства казначея",
};

const formatAmount = (value: string | number) =>
  Number(value).toLocaleString("ru-RU", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

export default function ExpenseJournalPage() {
  const { id = "" } = useParams();

  const [fundraising, setFundraising] =
    useState<FundraisingAPI.FundraisingSummary | null>(null);
  const [expenses, setExpenses] = useState<API.Expense[]>([]);
  const [estimateItems, setEstimateItems] = useState<EstimateAPI.EstimateItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<ExpenseForm>(initialForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [fundraisingData, expensesData, estimateData] = await Promise.all([
        FundraisingAPI.getFundraising(id),
        API.getExpenses(id, page),
        EstimateAPI.getEstimate(id).catch(() => null),
      ]);

      setFundraising(fundraisingData);
      setExpenses(expensesData.results);
      setTotal(expensesData.count);
      setEstimateItems(estimateData?.items ?? []);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Не удалось загрузить журнал расходов.",
      );
    } finally {
      setLoading(false);
    }
  }, [id, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateForm = <K extends keyof ExpenseForm>(
    field: K,
    value: ExpenseForm[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const openModal = () => {
    setForm(initialForm);
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setFormError(null);
  };

  const handleCreateExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const amount = form.amount.trim().replace(",", ".");
    const refundAmount = form.refund_amount.trim()
      ? form.refund_amount.trim().replace(",", ".")
      : null;
    const expenseDate = parseRuDate(form.date);
    const isMoneyValue = (value: string) => /^\d+(\.\d{1,2})?$/.test(value);
    const toCents = (value: string) => {
      const [whole, fraction = ""] = value.split(".");
      return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
    };

    if (!expenseDate || !form.category.trim() || !form.amount.trim()) {
      setFormError("Заполните дату в формате ДД.ММ.ГГГГ, статью расхода и сумму покупки.");
      return;
    }

    if (!isMoneyValue(amount) || toCents(amount) <= 0) {
      setFormError("Сумма покупки должна быть положительным числом с точностью до копеек.");
      return;
    }

    if (refundAmount !== null) {
      if (!isMoneyValue(refundAmount)) {
        setFormError("Сумма возврата должна быть указана с точностью до копеек.");
        return;
      }
      if (toCents(refundAmount) > toCents(amount)) {
        setFormError("Сумма возврата не может быть больше суммы покупки.");
        return;
      }
    }

    setSaving(true);

    try {
      await API.createExpense(id, {
        date: expenseDate,
        category: form.category.trim(),
        amount,
        source: paymentSourceLabels[form.payment_source],
        description: form.description.trim(),
        refund_amount: refundAmount ?? "",
        payment_source: form.payment_source,
        receipt: form.receipt,
        estimate_item_id: form.estimate_item_id ? Number(form.estimate_item_id) : null,
      });

      setForm(initialForm);
      setModalOpen(false);
      setPage(1);
      await loadData();
    } catch (requestError) {
      setFormError(
        requestError instanceof Error
          ? requestError.message
          : "Не удалось добавить статью расхода.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="expense-page">
      <nav className="expense-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span>‹</span>
        <Link to="/fundraisings">Сборы</Link>
        <span>‹</span>
        <span className="expense-breadcrumb-current">
          {fundraising?.title ?? "Журнал расходов"}
        </span>
      </nav>

      <section className="expense-card">
        <header className="expense-header">
          <h1>Журнал расходов</h1>
          <Link className="expense-back-button" to={`/fundraisings/${id}`}>
            Карточка сбора ‹
          </Link>
        </header>

        {error && (
          <p className="expense-error" role="alert">
            {error}
          </p>
        )}

        <div className="expense-table-wrap">
          <table className="expense-table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Статья расходов</th>
                <th>Статья сметы</th>
                <th>Сумма покупки, ₽</th>
                <th>Источник</th>
                <th>Чек</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="expense-empty" colSpan={6}>
                    Загрузка…
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td className="expense-empty" colSpan={6}>
                    Расходов пока нет
                  </td>
                </tr>
              ) : (
                expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{formatDateRu(expense.date)}</td>
                    <td>{expense.category}</td>
                    <td>{expense.estimate_item_title || "—"}</td>
                    <td>{formatAmount(expense.amount)}</td>
                    <td>{expense.source || "—"}</td>
                    <td>
                      {expense.receipt_url ? (
                        <a
                          href={expense.receipt_url}
                          target="_blank"
                          rel="noreferrer"
                          className="expense-receipt-link"
                        >
                          Открыть
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {Math.ceil(total / 20) > 1 && (
          <div className="fc-pager" aria-label="Страницы журнала расходов">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button>
            <span>{page} / {Math.ceil(total / 20)}</span>
            <button type="button" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((value) => value + 1)}>›</button>
          </div>
        )}

        <button
          className="expense-add-button"
          type="button"
          onClick={openModal}
        >
          Добавить статью расхода
        </button>
      </section>

      {modalOpen && (
        <div
          className="expense-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="expense-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-modal-title"
          >
            <h2 id="expense-modal-title">
              Добавить статью расхода
            </h2>

            <form onSubmit={handleCreateExpense}>
              <div className="expense-form-grid">
                <label className="expense-form-field">
                  <span>Дата</span>
                  <RussianDateInput
                    value={form.date}
                    onChange={(value) => updateForm("date", value)}
                    required
                  />
                </label>

                <label className="expense-form-field">
                  <span>Статья сметы (необязательно)</span>
                  <select
                    value={form.estimate_item_id}
                    onChange={(event) => {
                      const selectedId = event.currentTarget.value;
                      const selectedItem = estimateItems.find((item) => String(item.id) === selectedId);
                      updateForm("estimate_item_id", selectedId);
                      if (selectedItem) updateForm("category", selectedItem.title);
                    }}
                    disabled={estimateItems.length === 0}
                  >
                    <option value="">Не связывать со сметой</option>
                    {estimateItems.map((item) => (
                      <option key={item.id} value={String(item.id)}>{item.title}</option>
                    ))}
                  </select>
                </label>

                <label className="expense-form-field">
                  <span>Статья расхода</span>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(event) =>
                      updateForm("category", event.target.value)
                    }
                    readOnly={Boolean(form.estimate_item_id)}
                    maxLength={255}
                    required
                  />
                </label>

                <label className="expense-form-field">
                  <span>Сумма покупки, ₽</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(event) =>
                      updateForm("amount", event.target.value)
                    }
                    required
                  />
                </label>
              </div>

              <div className="expense-form-grid expense-form-grid-wide">
                <label className="expense-form-field">
                  <span>Описание расхода</span>
                  <input
                    type="text"
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                  />
                </label>

                <label className="expense-form-field">
                  <span>Возврат, ₽ (необязательно)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.refund_amount}
                    onChange={(event) =>
                      updateForm("refund_amount", event.target.value)
                    }
                  />
                </label>
              </div>

              <fieldset className="expense-payment-fieldset">
                <legend>Источник оплаты</legend>
                <div className="expense-payment-options">
                  <label className="expense-radio-option">
                    <input
                      type="radio"
                      name="payment_source"
                      checked={form.payment_source === "fundraising"}
                      onChange={() =>
                        updateForm("payment_source", "fundraising")
                      }
                    />
                    <span>Средства сбора</span>
                  </label>

                  <label className="expense-radio-option">
                    <input
                      type="radio"
                      name="payment_source"
                      checked={form.payment_source === "treasurer_personal"}
                      onChange={() =>
                        updateForm("payment_source", "treasurer_personal")
                      }
                    />
                    <span>Личные средства казначея</span>
                  </label>
                </div>
              </fieldset>

              <label className="expense-form-field expense-receipt-field">
                <span>Чек</span>
                <span className="expense-file-control">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(event) =>
                      updateForm(
                        "receipt",
                        event.target.files?.[0] ?? null,
                      )
                    }
                  />
                  <span>
                    {form.receipt
                      ? form.receipt.name
                      : "Прикрепить чек"}
                  </span>
                </span>
              </label>

              {formError && (
                <p className="expense-form-error" role="alert">
                  {formError}
                </p>
              )}

              <div className="expense-modal-actions">
                <button
                  type="button"
                  className="expense-cancel-button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="expense-submit-button"
                  disabled={saving}
                >
                  {saving ? "Добавление…" : "Добавить"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}