import { useState } from "react";
import { Link } from "react-router-dom";

import "../css/FundraisingsPage.css";

const fundraisingTypes = ["Фонд класса", "Целевой сбор", "Глобальный сбор"];
const fundraisingStatuses = ["Идет сбор", "Закрыт"];

const exampleFundraisings = [
  { id: 1, type: "Фонд класса", status: "Идет сбор", dueDate: "25.12.2026", collected: 30000, spent: null, balance: 30000 },
  { id: 2, type: "Целевой сбор", status: "Закрыт", dueDate: "25.10.2026", collected: 30000, spent: 30000, balance: null },
  { id: 3, type: "Глобальный сбор", status: "Закрыт", dueDate: "25.10.2026", collected: 50000, spent: 50000, balance: null },
  { id: 4, type: "Целевой сбор", status: "Закрыт", dueDate: "25.10.2026", collected: 4000, spent: 4000, balance: null },
  { id: 5, type: "Целевой сбор", status: "Закрыт", dueDate: "25.10.2026", collected: 1000, spent: 1000, balance: null },
];

function FundraisingsPage() {
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const fundraisings = exampleFundraisings.filter((fundraising) =>
    (!type || fundraising.type === type) && (!status || fundraising.status === status),
  );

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
          <Link className="fundraisings-create" to="/fundraisings/new">Создать сбор</Link>
        </div>

        <div className="fundraisings-filters">
          <label>
            Тип
            <span className="fundraisings-select">
              <select value={type} onChange={(event) => setType(event.currentTarget.value)}>
                <option value="">Все</option>
                {fundraisingTypes.map((option) => <option key={option}>{option}</option>)}
              </select>
            </span>
          </label>
          <label>
            Статус
            <span className="fundraisings-select">
              <select value={status} onChange={(event) => setStatus(event.currentTarget.value)}>
                <option value="">Все</option>
                {fundraisingStatuses.map((option) => <option key={option}>{option}</option>)}
              </select>
            </span>
          </label>
        </div>

        <div className="fundraisings-table-wrap" role="region" aria-label="Таблица сборов" tabIndex={0}>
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
              {fundraisings.map((fundraising) => (
                <tr key={fundraising.id}>
                  <th scope="row">Название сбора</th>
                  <td>{fundraising.type}</td>
                  <td>{fundraising.dueDate}</td>
                  <td>{fundraising.status}</td>
                  <td>{fundraising.collected}</td>
                  <td>{fundraising.spent ?? "-"}</td>
                  <td>{fundraising.balance ?? "-"}</td>
                </tr>
              ))}
              {fundraisings.length === 0 && (
                <tr>
                  <td colSpan={7}><span role="status">По выбранным фильтрам сборов нет.</span></td>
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
