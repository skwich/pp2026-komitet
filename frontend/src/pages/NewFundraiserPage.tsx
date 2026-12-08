import { useEffect, useState } from "react";
import type { SubmitEvent } from "react";
import { Link } from "react-router-dom";

import { groupParticipantsApi } from "../shared/api/GroupEdit";
import type { GroupData } from "../shared/api/GroupEdit";
import { groupsApi } from "../shared/api/GroupsList";
import "../css/NewFundraiserPage.css";

interface FundraiserGroup extends GroupData {
  id: string;
}

const paymentModes = [
  {
    value: "before-purchases",
    title: "До покупок",
    description: "Сначала собираем деньги по смете, затем оплачиваем покупки.",
  },
  {
    value: "reimbursement",
    title: "Возместить расходы",
    description: "Покупки уже оплачены. Рассчитываем взносы по внесенным расходам и чекам.",
  },
];

function NewFundraiserPage() {
  const [groups, setGroups] = useState<FundraiserGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [excludedChildren, setExcludedChildren] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);

  useEffect(() => {
    let active = true;

    async function loadGroups() {
      try {
        const summaries = await groupsApi.getGroups();
        const loaded = await Promise.all(
          summaries.map(async ({ id }) => ({
            ...await groupParticipantsApi.getGroup(id),
            id,
          })),
        );
        if (!active) return;

        setGroups(loaded);
        setSelectedGroupIds(loaded.map(({ id }) => id));
        setActiveGroupId(loaded[0]?.id ?? "");
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadGroups();
    return () => {
      active = false;
    };
  }, []);

  const selectedGroups = groups.filter(({ id }) => selectedGroupIds.includes(id));
  const availableGroups = groups.filter(({ id }) => !selectedGroupIds.includes(id));
  const activeGroup = selectedGroups.find(({ id }) => id === activeGroupId);

  function includedCount(group: FundraiserGroup) {
    return group.participants.length - (excludedChildren[group.id]?.length ?? 0);
  }

  function addGroup(id: string) {
    if (!id) return;

    setSelectedGroupIds((current) => [...current, id]);
    setActiveGroupId(id);
    setFeedback(null);
  }

  function removeGroup(id: string) {
    setSelectedGroupIds((current) => current.filter((groupId) => groupId !== id));
    if (activeGroupId === id) {
      setActiveGroupId(selectedGroups.find((group) => group.id !== id)?.id ?? "");
    }
    setFeedback(null);
  }

  function toggleChild(groupId: string, childId: string, included: boolean) {
    setExcludedChildren((current) => {
      const excluded = current[groupId] ?? [];
      return {
        ...current,
        [groupId]: included ? excluded.filter((id) => id !== childId) : [...excluded, childId],
      };
    });
    setFeedback(null);
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.namedItem("name") as HTMLInputElement;

    if (!name.value.trim()) {
      setFeedback({ error: true, message: "Введите название сбора." });
      name.focus();
      return;
    }

    if (!selectedGroups.some((group) => includedCount(group) > 0)) {
      setFeedback({ error: true, message: "Включите в сбор хотя бы одного ребёнка." });
      return;
    }

    setFeedback({ error: false, message: "Поля заполнены." });
  }

  return (
    <div className="new-fundraiser">
      <header className="new-fundraiser-topbar">
        <nav aria-label="Навигация по разделам">
          <Link to="/section-selection">Главная</Link>
          <span className="new-fundraiser-back-chevron" aria-hidden="true" />
          <Link to="/fundraisings">Сборы</Link>
        </nav>
      </header>

      <main className="new-fundraiser-main">
        <form className="new-fundraiser-card" onSubmit={handleSubmit} onInput={() => setFeedback(null)}>
          <h1>Новый сбор</h1>

          <div className="new-fundraiser-grid new-fundraiser-first-row">
            <label className="new-fundraiser-field">
              Название
              <input name="name" required />
            </label>
            <label className="new-fundraiser-field">
              Срок оплаты
              <input name="dueDate" type="date" required />
            </label>
          </div>

          <div className="new-fundraiser-grid new-fundraiser-group-row">
            <label className="new-fundraiser-field">
              Тип сбора
              <span className="new-fundraiser-select">
                <select name="fundraiserType">
                  <option value="all">Все</option>
                  <option value="class-fund">Фонд класса</option>
                  <option value="targeted">Целевой сбор</option>
                  <option value="global">Глобальный сбор</option>
                </select>
              </span>
            </label>

            <div className="new-fundraiser-field">
              <span id="new-fundraiser-groups-label">Группа</span>
              <div className="new-fundraiser-groups" role="group" aria-labelledby="new-fundraiser-groups-label">
                {selectedGroups.map((group) => (
                  <button
                    className="new-fundraiser-chip"
                    key={group.id}
                    type="button"
                    aria-label={`Убрать группу «${group.name || "Без названия"}»`}
                    onClick={() => removeGroup(group.id)}
                  >
                    {group.name || "Без названия"} <span aria-hidden="true">×</span>
                  </button>
                ))}
                {availableGroups.length > 0 && (
                  <select aria-label="Добавить группу" value="" onChange={(event) => addGroup(event.target.value)}>
                    <option value="" disabled>Добавить группу</option>
                    {availableGroups.map((group) => (
                      <option key={group.id} value={group.id}>{group.name || "Без названия"}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <fieldset className="new-fundraiser-modes">
            <legend>Когда собираем деньги?</legend>
            <div className="new-fundraiser-grid">
              {paymentModes.map((mode) => (
                <label key={mode.value} className="new-fundraiser-mode">
                  <span>
                    <input type="radio" name="paymentMode" value={mode.value} required />
                    <strong>{mode.title}</strong>
                  </span>
                  <span>{mode.description}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <section className="new-fundraiser-children" aria-labelledby="new-fundraiser-children-title">
            <h2 id="new-fundraiser-children-title">Список детей</h2>
            {selectedGroups.length > 0 ? (
              <div className="new-fundraiser-roster">
                <div className="new-fundraiser-roster-groups" role="group" aria-label="Группы детей">
                  {selectedGroups.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      aria-pressed={group.id === activeGroupId}
                      onClick={() => setActiveGroupId(group.id)}
                    >
                      {group.name ? `Группа ${group.name}` : "Группа без названия"}
                      <small>Включено: {includedCount(group)} из {group.participants.length}</small>
                    </button>
                  ))}
                </div>
                {activeGroup && activeGroup.participants.length > 0 ? (
                  <div className="new-fundraiser-roster-children">
                    {activeGroup.participants.map((child) => (
                      <label key={child.id}>
                        <input
                          type="checkbox"
                          checked={!excludedChildren[activeGroup.id]?.includes(child.id)}
                          onChange={(event) => toggleChild(activeGroup.id, child.id, event.target.checked)}
                        />
                        {child.childName}
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="new-fundraiser-roster-note">В этой группе пока нет детей.</p>
                )}
              </div>
            ) : (
              <div className="new-fundraiser-roster new-fundraiser-roster-empty">
                <p className="new-fundraiser-roster-note">
                  {loading && "Загружаем группы…"}
                  {loadError && "Не удалось загрузить группы."}
                  {!loading && !loadError && (groups.length > 0
                    ? "Добавьте группу, чтобы выбрать детей."
                    : <>Добавьте группу и детей в разделе <Link to="/groups">«Группы»</Link>.</>)}
                </p>
              </div>
            )}
          </section>

          <section className="new-fundraiser-details" aria-labelledby="new-fundraiser-details-title">
            <h2 id="new-fundraiser-details-title">Реквизиты для оплаты</h2>
            <div className="new-fundraiser-grid">
              <label className="new-fundraiser-field">
                ФИО получателя
                <input name="recipient" />
              </label>
              <label className="new-fundraiser-field">
                Ссылка для оплаты
                <input name="paymentUrl" type="url" pattern="https?://.+" />
              </label>
              <label className="new-fundraiser-field">
                Номер телефона для оплаты
                <input name="paymentPhone" type="tel" />
              </label>
              <label className="new-fundraiser-field">
                Банк
                <input name="bank" />
              </label>
            </div>
          </section>

          {feedback && (
            <p className="new-fundraiser-feedback" role={feedback.error ? "alert" : "status"}>
              {feedback.message}
            </p>
          )}
          <div className="new-fundraiser-actions">
            <Link to="/fundraisings">Отмена</Link>
            <button type="submit" disabled={loading}>Создать сбор</button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default NewFundraiserPage;
