import { useEffect, useState } from "react";
import type { SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { fundraisingsApi } from "../shared/api/Fundraisings";
import { groupParticipantsApi } from "../shared/api/GroupEdit";
import type { Participant } from "../shared/api/GroupEdit";
import { groupsApi } from "../shared/api/GroupsList";
import { RussianDateInput } from "../shared/components/RussianDateInput";
import { parseRuDate } from "../shared/lib/dateUtils";
import type { GroupSummary } from "../shared/api/GroupsList";
import "../css/NewFundraiserPage.css";
import type { CreateFundraisingInput } from "../shared/api/Fundraisings";

type ChildrenResult = Participant[] | "loading" | "error";

const paymentPhonePrefix = "+7 (";
const paymentPhoneTemplate = "+7 (xxx) xxx xx-xx";

const paymentModes = [
  {
    value: "before-purchases",
    title: "До покупок",
    description: "Сначала собираем деньги по смете, затем оплачиваем покупки.",
  },
  {
    value: "reimbursement",
    title: "Возместить расходы",
    description:
      "Покупки уже оплачены. Рассчитываем взносы по внесенным расходам и чекам.",
  },
];

function formatPaymentPhone(digits: string) {
  if (!digits) return paymentPhonePrefix;

  const [area, first, second, last] = [
    digits.slice(0, 3),
    digits.slice(3, 6),
    digits.slice(6, 8),
    digits.slice(8, 10),
  ];

  return (
    paymentPhonePrefix +
    area +
    (first ? ") " + first : "") +
    (second ? " " + second : "") +
    (last ? "-" + last : "")
  );
}

function applyPaymentPhoneMask(input: HTMLInputElement) {
  const { value, selectionStart } = input;
  const digits = value.replace(/\D/g, "");
  const hasPrefix =
    /^\s*(?:\+7|7 \()/.test(value) || /^[78][0-9]{10}$/.test(digits);
  const localDigits = digits.slice(hasPrefix ? 1 : 0);
  const formatted = formatPaymentPhone(localDigits);

  if (value === formatted) return;

  const digitsBeforeCaret = value
    .slice(0, selectionStart ?? value.length)
    .replace(/\D/g, "").length;
  const localDigitsBeforeCaret = Math.max(
    0,
    digitsBeforeCaret - Number(hasPrefix),
  );
  const caret =
    localDigitsBeforeCaret > 0
      ? formatPaymentPhone(localDigits.slice(0, localDigitsBeforeCaret)).length
      : Math.min(4, formatted.length);

  input.value = formatted;
  input.setSelectionRange(caret, caret);
}

function NewFundraiserPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [childrenByGroup, setChildrenByGroup] = useState<
    Record<string, ChildrenResult | undefined>
  >({});
  const [excludedChildren, setExcludedChildren] = useState<
    Record<string, string[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [feedback, setFeedback] = useState<{
    error: boolean;
    message: string;
  } | null>(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadGroups() {
      try {
        const treasurerGroups = await groupsApi.getGroups();
        if (active) setGroups(treasurerGroups);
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

  const selectedGroups = groups.filter(({ id }) =>
    selectedGroupIds.includes(id),
  );
  const availableGroups = groups.filter(
    ({ id }) => !selectedGroupIds.includes(id),
  );
  const activeChildren = childrenByGroup[activeGroupId];

  function includedChildren(groupId: string, children: Participant[]) {
    return children.filter(
      ({ id }) => !excludedChildren[groupId]?.includes(id),
    );
  }

  async function loadChildren(groupId: string) {
    setChildrenByGroup((current) => ({ ...current, [groupId]: "loading" }));
    try {
      const { participants } = await groupParticipantsApi.getGroup(groupId);
      setChildrenByGroup((current) => ({
        ...current,
        [groupId]: participants,
      }));
    } catch {
      setChildrenByGroup((current) => ({ ...current, [groupId]: "error" }));
    }
  }

  function addGroup(id: string) {
    if (!id) return;

    setSelectedGroupIds((current) => [...current, id]);
    setActiveGroupId(id);
    setFeedback(null);
    if (!childrenByGroup[id] || childrenByGroup[id] === "error")
      void loadChildren(id);
  }

  function removeGroup(id: string) {
    setSelectedGroupIds((current) =>
      current.filter((groupId) => groupId !== id),
    );
    if (activeGroupId === id) {
      setActiveGroupId(
        selectedGroups.find((group) => group.id !== id)?.id ?? "",
      );
    }
    setFeedback(null);
  }

  function toggleChild(groupId: string, childId: string, included: boolean) {
    setExcludedChildren((current) => {
      const excluded = current[groupId] ?? [];
      return {
        ...current,
        [groupId]: included
          ? excluded.filter((id) => id !== childId)
          : [...excluded, childId],
      };
    });
    setFeedback(null);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    const name = field("name");
    const dueDateIso = parseRuDate(dueDate);

    if (!name) {
      setFeedback({ error: true, message: "Введите название сбора." });
      form.querySelector<HTMLInputElement>('[name="name"]')?.focus();
      return;
    }

    if (!dueDateIso) {
      setFeedback({ error: true, message: "Укажите срок оплаты в формате ДД.ММ.ГГГГ." });
      return;
    }

    if (loadError) {
      setFeedback({ error: true, message: "Не удалось загрузить группы." });
      return;
    }

    if (selectedGroups.length === 0) {
      setFeedback({
        error: true,
        message:
          groups.length > 0
            ? "Выберите хотя бы одну группу."
            : "У вас нет групп для выбора.",
      });
      return;
    }

    const groupsWithChildren = selectedGroups.flatMap(({ id }) => {
      const children = childrenByGroup[id];
      return Array.isArray(children) ? [{ id, children }] : [];
    });

    if (groupsWithChildren.length !== selectedGroups.length) {
      setFeedback({
        error: true,
        message: selectedGroups.some(
          ({ id }) => childrenByGroup[id] === "error",
        )
          ? "Не удалось загрузить детей одной или нескольких групп."
          : "Дождитесь загрузки списка детей.",
      });
      return;
    }

    const participantIds = groupsWithChildren.flatMap(({ id, children }) =>
      includedChildren(id, children).map((child) => child.id),
    );
    if (participantIds.length === 0) {
      setFeedback({
        error: true,
        message: "Включите в сбор хотя бы одного ребёнка.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await fundraisingsApi.create({
        name,
        dueDate: dueDateIso,
        fundraiserType: field(
          "fundraiserType",
        ) as CreateFundraisingInput["fundraiserType"],
        paymentMode: field(
          "paymentMode",
        ) as CreateFundraisingInput["paymentMode"],

        groupIds: selectedGroupIds,
        participantIds,

        recipient: field("recipient"),
        paymentUrl: field("paymentUrl"),
        paymentPhone: field("paymentPhone"),
        bank: field("bank"),
        publishImmediately: data.get("publishImmediately") === "on",
      });
      void navigate(`/fundraisings/${encodeURIComponent(created.id)}`, { replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setFeedback({
        error: true,
        message: message
          ? `Не удалось создать сбор. ${message}`
          : "Не удалось создать сбор.",
      });
    } finally {
      setSubmitting(false);
    }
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
        <form
          className="new-fundraiser-card"
          onSubmit={handleSubmit}
          onInput={() => setFeedback(null)}
        >
          <h1>Новый сбор</h1>

          <fieldset className="new-fundraiser-fields" disabled={submitting}>
            <div className="new-fundraiser-grid new-fundraiser-first-row">
              <label className="new-fundraiser-field">
                Название
                <input name="name" required />
              </label>
              <label className="new-fundraiser-field">
                Срок оплаты
                <RussianDateInput value={dueDate} onChange={setDueDate} required />
              </label>
            </div>

            <div className="new-fundraiser-grid new-fundraiser-group-row">
              <label className="new-fundraiser-field">
                Тип сбора
                <span className="new-fundraiser-select">
                  <select name="fundraiserType" defaultValue="" required>
                    <option value="" disabled>
                      Выберите тип сбора
                    </option>
                    <option value="class-fund">Фонд класса</option>
                    <option value="targeted">Целевой сбор</option>
                    <option value="global">Глобальный сбор</option>
                  </select>
                </span>
              </label>

              <div
                className="new-fundraiser-field"
                role="group"
                aria-labelledby="new-fundraiser-groups-label"
              >
                <span id="new-fundraiser-groups-label">Группа</span>
                {availableGroups.length > 0 && (
                  <span className="new-fundraiser-select">
                    <select
                      aria-label="Добавить группу"
                      value=""
                      onChange={(event) => addGroup(event.target.value)}
                    >
                      <option value="" disabled>
                        Добавить группу
                      </option>
                      {availableGroups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name || "Без названия"}
                        </option>
                      ))}
                    </select>
                  </span>
                )}
                {(groups.length === 0 || selectedGroups.length > 0) && (
                  <div className="new-fundraiser-groups">
                    {loading && <span role="status">Загружаем группы…</span>}
                    {loadError && (
                      <span role="alert">Не удалось загрузить группы.</span>
                    )}
                    {!loading && !loadError && groups.length === 0 && (
                      <span aria-label="Нет групп">—</span>
                    )}
                    {selectedGroups.map((group) => (
                      <button
                        className="new-fundraiser-chip"
                        key={group.id}
                        type="button"
                        aria-label={`Убрать группу «${group.name || "Без названия"}»`}
                        onClick={() => removeGroup(group.id)}
                      >
                        {group.name || "Без названия"}{" "}
                        <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <fieldset className="new-fundraiser-modes">
              <legend>Когда собираем деньги?</legend>
              <div className="new-fundraiser-grid">
                {paymentModes.map((mode) => (
                  <label key={mode.value} className="new-fundraiser-mode">
                    <span>
                      <input
                        type="radio"
                        name="paymentMode"
                        value={mode.value}
                        required
                      />
                      <strong>{mode.title}</strong>
                    </span>
                    <span>{mode.description}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="new-fundraiser-publish-option">
              <input name="publishImmediately" type="checkbox" />
              <span>
                <strong>Опубликовать сразу</strong>
                <small>
                  Сбор станет доступен родителям сразу после создания. Смету или расходы
                  можно будет добавить позднее.
                </small>
              </span>
            </label>

            <section
              className="new-fundraiser-children"
              aria-labelledby="new-fundraiser-children-title"
            >
              <h2 id="new-fundraiser-children-title">Список детей</h2>
              {selectedGroups.length > 0 ? (
                <div className="new-fundraiser-roster">
                  <div
                    className="new-fundraiser-roster-groups"
                    role="group"
                    aria-label="Группы детей"
                  >
                    {selectedGroups.map((group) => {
                      const children = childrenByGroup[group.id];
                      return (
                        <button
                          key={group.id}
                          type="button"
                          aria-pressed={group.id === activeGroupId}
                          onClick={() => setActiveGroupId(group.id)}
                        >
                          {group.name
                            ? `Группа ${group.name}`
                            : "Группа без названия"}
                          {Array.isArray(children) && (
                            <small>
                              Включено:{" "}
                              {includedChildren(group.id, children).length} из{" "}
                              {children.length}
                            </small>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {Array.isArray(activeChildren) &&
                  activeChildren.length > 0 ? (
                    <div className="new-fundraiser-roster-children">
                      {activeChildren.map((child) => (
                        <label key={child.id}>
                          <input
                            type="checkbox"
                            checked={
                              !excludedChildren[activeGroupId]?.includes(
                                child.id,
                              )
                            }
                            onChange={(event) =>
                              toggleChild(
                                activeGroupId,
                                child.id,
                                event.target.checked,
                              )
                            }
                          />
                          {child.childName}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="new-fundraiser-roster-note" role="status">
                      {activeChildren === "error" &&
                        "Не удалось загрузить детей этой группы."}
                      {activeChildren === "loading" && "Загружаем детей…"}
                      {Array.isArray(activeChildren) &&
                        "В этой группе пока нет детей."}
                    </p>
                  )}
                </div>
              ) : (
                <div className="new-fundraiser-roster new-fundraiser-roster-empty">
                  <p className="new-fundraiser-roster-note">
                    {!loading && !loadError && groups.length > 0
                      ? "Выберите группу, чтобы увидеть список детей."
                      : "—"}
                  </p>
                </div>
              )}
            </section>

            <section
              className="new-fundraiser-details"
              aria-labelledby="new-fundraiser-details-title"
            >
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
                  <span className="new-fundraiser-phone">
                    <input
                      name="paymentPhone"
                      type="tel"
                      placeholder={paymentPhoneTemplate}
                      pattern="\+7 \([0-9]{3}\) [0-9]{3} [0-9]{2}-[0-9]{2}"
                      title="Введите номер в формате +7 (xxx) xxx xx-xx"
                      onFocus={(event) => {
                        const input = event.currentTarget;
                        if (input.value) return;
                        input.value = paymentPhonePrefix;
                        setPaymentPhone(input.value);
                      }}
                      onClick={(event) => {
                        const input = event.currentTarget;
                        if (input.value === paymentPhonePrefix) {
                          input.setSelectionRange(
                            paymentPhonePrefix.length,
                            paymentPhonePrefix.length,
                          );
                        }
                      }}
                      onChange={(event) => {
                        applyPaymentPhoneMask(event.currentTarget);
                        setPaymentPhone(event.currentTarget.value);
                      }}
                      onPaste={(event) => {
                        const input = event.currentTarget;
                        if (input.value !== paymentPhonePrefix) return;
                        event.preventDefault();
                        input.value = event.clipboardData.getData("text");
                        applyPaymentPhoneMask(input);
                        setPaymentPhone(input.value);
                      }}
                      onBlur={(event) => {
                        if (event.currentTarget.value !== paymentPhonePrefix)
                          return;
                        event.currentTarget.value = "";
                        setPaymentPhone("");
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          event.currentTarget.value === paymentPhonePrefix
                        ) {
                          event.currentTarget.value = "";
                          setPaymentPhone("");
                        }
                      }}
                    />
                    {paymentPhone && (
                      <span
                        className="new-fundraiser-phone-mask"
                        aria-hidden="true"
                      >
                        <span>{paymentPhone}</span>
                        {paymentPhoneTemplate.slice(paymentPhone.length)}
                      </span>
                    )}
                  </span>
                </label>
                <label className="new-fundraiser-field">
                  Банк
                  <input name="bank" />
                </label>
              </div>
            </section>
          </fieldset>

          {feedback && (
            <p
              className="new-fundraiser-feedback"
              role={feedback.error ? "alert" : "status"}
            >
              {feedback.message}
            </p>
          )}
          <div className="new-fundraiser-actions">
            <Link to="/fundraisings">Отмена</Link>
            <button type="submit" disabled={loading || submitting}>
              {submitting ? "Создаём сбор…" : "Создать сбор"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default NewFundraiserPage;
