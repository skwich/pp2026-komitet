import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import * as XLSX from "xlsx";

import { groupParticipantsApi } from "../shared/api/Groups";
import type {
  GroupData,
  ParentContactInput,
  Participant,
  ParticipantInput,
} from "../shared/api/Groups";
import "../css/GroupsPage.css";

type ParentForm = ParentContactInput;
type EditorForm = {
  childName: string;
  parents: ParentForm[];
};

const emptyParent: ParentForm = {
  fullName: "",
  phone: "",
  cabinetUrl: "",
};

const emptyForm = (): EditorForm => ({
  childName: "",
  parents: [{ ...emptyParent }],
});

function normalizeHeader(value: string): string {
  return value
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[\s_]+/g, "")
    .trim();
}

function getCell(row: Record<string, unknown>, possibleHeaders: string[]): string {
  const wanted = possibleHeaders.map(normalizeHeader);
  const key = Object.keys(row).find((header) => wanted.includes(normalizeHeader(header)));
  if (!key || row[key] === null || row[key] === undefined) return "";
  return String(row[key]).trim();
}

function parseExcelFile(buffer: ArrayBuffer): ParticipantInput[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error("В Excel-файле нет листов.");

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  const grouped = new Map<string, ParticipantInput>();

  for (const row of rows) {
    const childName = getCell(row, ["Ребенок", "Ребёнок", "ФИО ребенка", "ФИО ребёнка"]);
    if (!childName) continue;

    const key = childName.toLocaleLowerCase("ru-RU");
    let participant = grouped.get(key);

    if (!participant) {
      participant = { childName, parents: [] };
      grouped.set(key, participant);
    }

    const parent: ParentContactInput = {
      fullName: getCell(row, ["Родители", "Родитель", "ФИО родителя"]),
      phone: getCell(row, ["Телефон родителей", "Телефон родителя", "Телефон"]),
      cabinetUrl: getCell(row, ["Кабинеты родителей", "Кабинет родителя", "Ссылка на кабинет"]),
    };

    if (parent.fullName || parent.phone || parent.cabinetUrl) {
      const duplicate = participant.parents.some(
        (item) =>
          item.fullName === parent.fullName &&
          item.phone === parent.phone &&
          item.cabinetUrl === parent.cabinetUrl,
      );
      if (!duplicate) participant.parents.push(parent);
    }
  }

  return [...grouped.values()];
}

function getCabinetHref(value: string): string | null {
  const url = value.trim();
  if (url.startsWith("/") || /^https?:\/\//i.test(url)) return url;
  return null;
}

function toEditorForm(participant: Participant): EditorForm {
  return {
    childName: participant.childName,
    parents: participant.parents.length
      ? participant.parents.map(({ fullName, phone, cabinetUrl }) => ({ fullName, phone, cabinetUrl }))
      : [{ ...emptyParent }],
  };
}

function GroupsPage() {
  const { groupId: routeGroupId } = useParams<{ groupId: string }>();
  const groupId = routeGroupId ?? "demo";

  const [group, setGroup] = useState<GroupData>({ name: "", participants: [] });
  const [groupName, setGroupName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EditorForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;

    groupParticipantsApi
      .getGroup(groupId)
      .then((data) => {
        if (!isActive) return;
        setGroup(data);
        setGroupName(data.name);
      })
      .catch((err: unknown) => {
        if (isActive) setError(err instanceof Error ? err.message : "Не удалось загрузить список.");
      })
      .finally(() => {
        if (isActive) setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [groupId]);

  const selectedParticipant = group.participants.find((item) => item.id === selectedId) ?? null;

  async function handleGroupNameBlur() {
    if (groupName === group.name) return;

    setSavingName(true);
    setError("");
    try {
      await groupParticipantsApi.updateGroupName(groupId, groupName.trim());
      setGroup((current) => ({ ...current, name: groupName.trim() }));
      setGroupName(groupName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сохранить название.");
    } finally {
      setSavingName(false);
    }
  }

  function openAddDialog() {
    setEditingId(null);
    setForm(emptyForm());
    setEditorError("");
    setEditorOpen(true);
  }

  function openEditDialog() {
    if (!selectedParticipant) return;
    setEditingId(selectedParticipant.id);
    setForm(toEditorForm(selectedParticipant));
    setEditorError("");
    setEditorOpen(true);
  }

  function updateParent(index: number, field: keyof ParentForm, value: string) {
    setForm((current) => ({
      ...current,
      parents: current.parents.map((parent, parentIndex) =>
        parentIndex === index ? { ...parent, [field]: value } : parent,
      ),
    }));
  }

  async function handleSaveParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEditorError("");

    const childName = form.childName.trim();
    if (!childName) {
      setEditorError("Введите имя ребёнка.");
      return;
    }

    const parents = form.parents
      .map((parent) => ({
        fullName: parent.fullName.trim(),
        phone: parent.phone.trim(),
        cabinetUrl: parent.cabinetUrl.trim(),
      }))
      .filter((parent) => parent.fullName || parent.phone || parent.cabinetUrl);

    const input: ParticipantInput = { childName, parents };

    setSaving(true);
    try {
      if (editingId) {
        await groupParticipantsApi.updateParticipant(groupId, editingId, input);
      } else {
        const created = await groupParticipantsApi.createParticipant(groupId, input);
        setSelectedId(created.id);
      }

      const updatedGroup = await groupParticipantsApi.getGroup(groupId);
      setGroup(updatedGroup);
      if (editingId) setSelectedId(editingId);
      setEditorOpen(false);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : "Не удалось сохранить участника.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveParticipant() {
    if (!confirmRemoveId) return;

    setRemoving(true);
    setError("");
    try {
      await groupParticipantsApi.deleteParticipant(groupId, confirmRemoveId);
      setGroup(await groupParticipantsApi.getGroup(groupId));
      if (selectedId === confirmRemoveId) setSelectedId(null);
      setConfirmRemoveId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось убрать ребёнка из группы.");
    } finally {
      setRemoving(false);
    }
  }

  async function handleExcelFile(event: ChangeEvent<HTMLInputElement>) {
    const inputElement = event.currentTarget;
    const file = inputElement.files?.[0];
    if (!file) return;

    setImporting(true);
    setError("");
    try {
      const importedParticipants = parseExcelFile(await file.arrayBuffer());
      if (importedParticipants.length === 0) {
        throw new Error("В файле не найдены строки с заполненным столбцом «Ребёнок».");
      }

      await groupParticipantsApi.importParticipants(groupId, importedParticipants);
      setGroup(await groupParticipantsApi.getGroup(groupId));
      setFileName(file.name);
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось прочитать Excel-файл.");
    } finally {
      setImporting(false);
      inputElement.value = "";
    }
  }

  return (
    <div className="group-page">
      <div className="group-context">Группа: список участников</div>
      <header className="group-topbar">
        <nav className="group-breadcrumbs" aria-label="Навигация">
          <Link to="/home">Главная</Link>
          <span aria-hidden="true">‹</span>
          <Link to="/groups">Группы</Link>
        </nav>
      </header>

      <main className="group-card">
        <div className="group-name-field">
          <label htmlFor="group-name">Название</label>
          <input
            id="group-name"
            type="text"
            placeholder="Введите название"
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            onBlur={handleGroupNameBlur}
          />
          {savingName && <span className="field-note">Сохранение...</span>}
        </div>

        <div className="excel-field">
          <span className="field-label">Загрузите Excel-файл</span>
          <label className={`excel-dropzone ${importing ? "is-disabled" : ""}`}>
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={importing}
              onChange={handleExcelFile}
            />
            <span>{importing ? "Загрузка файла..." : fileName || "Выбрать файл"}</span>
          </label>
          <span className="field-note">Столбцы: Ребёнок, Родители, Телефон родителей, Кабинеты родителей</span>
        </div>

        {error && <p className="group-error" role="alert">{error}</p>}

        <div className="group-content">
          <div className="participants-table-wrap">
            {loading ? (
              <p className="table-message">Загрузка списка...</p>
            ) : (
              <table className="participants-table">
                <thead>
                  <tr>
                    <th>Ребёнок</th>
                    <th>Родители</th>
                    <th>Телефон родителей</th>
                    <th>Кабинеты родителей</th>
                    <th aria-label="Действия" />
                  </tr>
                </thead>
                <tbody>
                  {group.participants.length === 0 ? (
                    <tr>
                      <td className="empty-table" colSpan={5}>Пока нет добавленных детей</td>
                    </tr>
                  ) : (
                    group.participants.map((participant) => {
                      const parents = participant.parents.length
                        ? participant.parents
                        : [{ id: `${participant.id}-empty`, fullName: "", phone: "", cabinetUrl: "" }];

                      return parents.map((parent, index) => (
                        <tr
                          key={`${participant.id}-${parent.id}`}
                          className={selectedId === participant.id ? "is-selected" : ""}
                          onClick={() => setSelectedId(participant.id)}
                          aria-selected={selectedId === participant.id}
                        >
                          {index === 0 && (
                            <td className="child-name-cell" rowSpan={parents.length}>
                              {participant.childName}
                            </td>
                          )}
                          <td>{parent.fullName || "—"}</td>
                          <td>{parent.phone || "—"}</td>
                          <td>
                            {getCabinetHref(parent.cabinetUrl) ? (
                              <a href={getCabinetHref(parent.cabinetUrl) ?? undefined} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>
                                Открыть
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                          {index === 0 && (
                            <td className="remove-cell" rowSpan={parents.length}>
                              <button
                                type="button"
                                className="remove-icon-button"
                                aria-label={`Убрать ${participant.childName} из группы`}
                                title="Убрать из группы"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setConfirmRemoveId(participant.id);
                                }}
                              >
                                ×
                              </button>
                            </td>
                          )}
                        </tr>
                      ));
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          <aside className="table-actions">
            <button type="button" className="primary-button" onClick={openAddDialog}>
              Добавить строку
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={!selectedParticipant}
              onClick={openEditDialog}
            >
              Изменить
            </button>
          </aside>
        </div>
      </main>

      {editorOpen && (
        <div className="dialog-backdrop">
          <form className="dialog-card participant-dialog" onSubmit={handleSaveParticipant}>
            <h2>{editingId ? "Изменить данные ребёнка" : "Добавить ребёнка"}</h2>

            <label className="dialog-field">
              <span>ФИО ребёнка</span>
              <input
                autoFocus
                value={form.childName}
                onChange={(event) => setForm((current) => ({ ...current, childName: event.target.value }))}
                placeholder="Введите ФИО ребёнка"
                required
              />
            </label>

            <div className="parents-editor-heading">
              <h3>Родители</h3>
              <button
                type="button"
                className="text-button"
                onClick={() => setForm((current) => ({ ...current, parents: [...current.parents, { ...emptyParent }] }))}
              >
                + Добавить родителя
              </button>
            </div>

            {form.parents.map((parent, index) => (
              <div className="parent-editor" key={index}>
                <div className="dialog-field">
                  <label htmlFor={`parent-name-${index}`}>ФИО родителя</label>
                  <input
                    id={`parent-name-${index}`}
                    value={parent.fullName}
                    onChange={(event) => updateParent(index, "fullName", event.target.value)}
                    placeholder="Введите ФИО"
                  />
                </div>
                <div className="dialog-field">
                  <label htmlFor={`parent-phone-${index}`}>Телефон</label>
                  <input
                    id={`parent-phone-${index}`}
                    type="tel"
                    value={parent.phone}
                    onChange={(event) => updateParent(index, "phone", event.target.value)}
                    placeholder="+7..."
                  />
                </div>
                {form.parents.length > 1 && (
                  <button
                    type="button"
                    className="text-button danger-text-button"
                    onClick={() => setForm((current) => ({
                      ...current,
                      parents: current.parents.filter((_, parentIndex) => parentIndex !== index),
                    }))}
                  >
                    Удалить родителя
                  </button>
                )}
              </div>
            ))}

            {editorError && <p className="group-error" role="alert">{editorError}</p>}

            <div className="dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setEditorOpen(false)} disabled={saving}>
                Отмена
              </button>
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Сохранение..." : "Сохранить"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmRemoveId && (
        <div className="dialog-backdrop">
          <div className="dialog-card remove-dialog" role="alertdialog" aria-modal="true" aria-labelledby="remove-title">
            <h2 id="remove-title">Убрать из группы?</h2>
            <p>
              Ребёнок исчезнет из списка и не будет предлагаться для новых сборов.
              История, долги и участие в текущих сборах сохраняются.
              Возврат не создаётся, долг не списывается.
            </p>
            <div className="dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmRemoveId(null)} disabled={removing}>
                Отмена
              </button>
              <button type="button" className="primary-button" onClick={handleRemoveParticipant} disabled={removing}>
                {removing ? "Убираем..." : "Убрать"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GroupsPage;
