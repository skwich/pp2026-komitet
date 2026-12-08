import { Link } from "react-router-dom";

import "../css/FundraisingsPage.css";

const fundraisingTypes = ["Фонд класса", "Целевой сбор", "Глобальный сбор"];
const fundraisingStatuses = ["Идет сбор", "Закрыт"];

function FundraisingsPage() {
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
              <select defaultValue="">
                <option value="">Все</option>
                {fundraisingTypes.map((option) => <option key={option}>{option}</option>)}
              </select>
            </span>
          </label>
          <label>
            Статус
            <span className="fundraisings-select">
              <select defaultValue="">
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
              <tr>
                <td colSpan={7}>Сборов пока нет.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

export default FundraisingsPage;
