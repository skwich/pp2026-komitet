
import { useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";

import "../css/PersonalFamilyAccountPage.css";

interface Expense {
  id: number;
  name: string;
  amount: number;
}

interface Payment {
  id: number;
  date: string;
  amount: number;
  confirmation: string;
  status: string;
}

export interface PersonalAccountData {
  totalAccrued: number;
  paid: number;
  remaining: number;
  expenses: Expense[];
  payments: Payment[];
}

function PersonalFamilyAccountPage() {
  // Данные будут поступать из API.
  // Пока серверное подключение не реализовано, данных нет.
  const [accountData, setAccountData] =
    useState<PersonalAccountData | null>(null);

  const [historyOpen, setHistoryOpen] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (file) {
      setSelectedFile(file);
    }
  }

  function handleUploadReceipt() {
    fileInputRef.current?.click();
  }

  function handleOpenReport() {
    console.log("Узнать что кнопка должна выводить")
  }

  function formatAmount(amount: number) {
    return amount.toLocaleString("ru-RU");
  }

  return (
    <div className="personal-account-page">

      <header className="personal-account-header">
        <nav className="personal-account-breadcrumbs">
          <Link to="/">Главная</Link>
          <span>‹</span>
          <Link to="/my-children">Мои дети</Link>
          <span>‹</span>
          <p>Персональный счет семьи</p>
        </nav>
      </header>

      <main className="personal-account-main">
        <section className="personal-account-card">
          <div className="personal-account-title-row">
            <h1>Персональный счет семьи</h1>

            <button
              type="button"
              className="personal-account-primary-button"
              onClick={handleOpenReport}
            >
              Открыть отчет
            </button>
          </div>

          <div className="account-statistics">

            <div className="account-stat-card">
              <span>Начислено всего</span>
              <strong>
                {accountData
                  ? formatAmount(accountData.totalAccrued)
                  : "—"}
              </strong>
            </div>

            <div className="account-stat-card">
              <span>Внесено</span>
              <strong>
                {accountData
                  ? formatAmount(accountData.paid)
                  : "—"}
              </strong>
            </div>

            <div className="account-stat-card">
              <span>Осталось оплатить</span>
              <strong>
                {accountData
                  ? formatAmount(accountData.remaining)
                  : "—"}
              </strong>
            </div>

          </div>

          <div className="account-table-wrapper">
            <table className="account-table expenses-table">
              <thead>
                <tr>
                  <th>Статья затрат</th>
                  <th>Начислено, ₽</th>
                </tr>
              </thead>

              <tbody>
                {accountData && accountData.expenses.length > 0 ? (
                  accountData.expenses.map((expense) => (
                    <tr key={expense.id}>
                      <td>{expense.name}</td>
                      <td>{formatAmount(expense.amount)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={2} className="account-empty-state">
                      Данные отсутствуют
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="payment-history-section">

            <div className="payment-history-header">

              <button
                type="button"
                className="payment-history-toggle"
                onClick={() => setHistoryOpen((prev) => !prev)}
                aria-expanded={historyOpen}
              >
                История оплат

                <svg
                  className={`history-chevron ${
                    historyOpen ? "history-chevron-open" : ""
                  }`}
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              <button
                type="button"
                className="personal-account-primary-button upload-receipt-button"
                onClick={handleUploadReceipt}
              >
                Загрузить чек
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                hidden
                onChange={handleFileChange}
              />

            </div>

            {selectedFile && (
              <div className="selected-receipt">
                Выбран файл: {selectedFile.name}
              </div>
            )}

            {historyOpen && (
              <div className="account-table-wrapper payment-table-wrapper">
                <table className="account-table payment-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Сумма</th>
                      <th>Подтверждение</th>
                      <th>Статус</th>
                    </tr>
                  </thead>

                  <tbody>
                    {accountData && accountData.payments.length > 0 ? (
                      accountData.payments.map((payment) => (
                        <tr key={payment.id}>
                          <td>{payment.date}</td>
                          <td>{formatAmount(payment.amount)}</td>
                          <td>{payment.confirmation}</td>
                          <td>{payment.status}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="account-empty-state">
                          История оплат отсутствует
                        </td>
                      </tr>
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