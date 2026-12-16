import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getFundraising } from "../shared/api/FundraisingCard";
import type { EstimateAmounts } from "../shared/api/FundraisingEstimate";
import "../css/FundraisingEstimatePage.css";

const amountColumns: { key: keyof EstimateAmounts; label: string }[] = [
  { key: "planned", label: "План, ₽" },
  { key: "per_child", label: "На ребёнка, ₽" },
  { key: "per_accompanying_adult", label: "Со взрослого сопровождающего, ₽" },
  { key: "per_accompanying_child", label: "С ребёнка сопровождающего, ₽" },
];

export default function FundraisingEstimatePage() {
  const { id = "" } = useParams();
  const [fundraising, setFundraising] = useState<{ id: string; title: string }>();
  const cardPath = `/fundraisings/${id}`;

  useEffect(() => {
    let cancelled = false;

    getFundraising(id)
      .then(({ title }) => {
        if (!cancelled) setFundraising({ id, title });
      })
      .catch(() => {
        if (!cancelled) setFundraising(undefined);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="estimate-page">
      <nav className="estimate-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span aria-hidden="true">‹</span>
        <Link to="/fundraisings">Сборы</Link>
        <span aria-hidden="true">‹</span>
        <Link to={cardPath}>
          {fundraising?.id === id ? fundraising.title : "Карточка сбора"}
        </Link>
      </nav>

      <main className="estimate-card" aria-labelledby="estimate-heading">
        <header className="estimate-header">
          <h1 id="estimate-heading">Смета сбора</h1>
          <Link className="estimate-back" to={cardPath}>
            Карточка сбора <span aria-hidden="true">‹</span>
          </Link>
        </header>

        <div className="estimate-actions">
          <button type="button" disabled>+ Добавить статью</button>
        </div>

        <div className="estimate-table-scroll" tabIndex={0} role="region" aria-label="Таблица сметы">
          <table className="estimate-table">
            <thead>
              <tr>
                <th scope="col">Статья затрат</th>
                <th scope="col">Правило деления</th>
                {amountColumns.map(({ key, label }) => (
                  <th scope="col" key={key}>{label}</th>
                ))}
                <th scope="col" aria-label="Действия" />
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={amountColumns.length + 3} className="estimate-status">
                  Смета пока недоступна
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Итого</th>
                <td />
                {amountColumns.map(({ key }) => <td key={key}>—</td>)}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <form aria-labelledby="estimate-conditions">
          <h2 id="estimate-conditions">Индивидуальные условия</h2>
          <fieldset disabled>
            <label>
              Ребёнок
              <select defaultValue="">
                <option value="">Выберите ребёнка</option>
              </select>
            </label>
            <label>
              Скидка
              <input type="text" inputMode="decimal" />
            </label>
            <label className="estimate-reason">
              Причина
              <input type="text" />
            </label>
            <button type="submit">Применить</button>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
