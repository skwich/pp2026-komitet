
import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";

import { groupParticipantsApi } from "../shared/api/GroupEdit";
import type {
  GroupData,
  ParentContactInput,
  Participant,
  ParticipantInput,
} from "../shared/api/GroupEdit";
import "../css/GroupEditPage.css";

type ParentForm = ParentContactInput;

type EditorForm = {
  childName: string;
  parents: ParentForm[];
};

const emptyParent: ParentForm = {
  fullName: "",
  phone: "",
};

const emptyForm = (): EditorForm => ({
  childName: "",
  parents: [{ ...emptyParent }],
});

const EXCEL_HEADERS = [
  "ФИО ребенка",
  "ФИО родителей",
  "Телефоны родителей",
];

function normalizeHeader(value: string): string {
  return value
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[\s_]+/g, "")
    .trim();
}

function downloadExcelTemplate() {
  const worksheet = XLSX.utils.aoa_to_sheet([
    EXCEL_HEADERS,
  ]);

  worksheet["!cols"] = [
    { wch: 35 },
    { wch: 35 },
    { wch: 25 },
  ];

  worksheet["!autofilter"] = {
    ref: "A1:C1",
  };

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "Список детей",
  );

  XLSX.writeFile(
    workbook,
    "Шаблон_списка_детей.xlsx",
  );
}

function parseExcelFile(buffer: ArrayBuffer): ParticipantInput[] {
  let workbook: XLSX.WorkBook;

  try {
    workbook = XLSX.read(buffer, {
      type: "array",
    });
  } catch {
    throw new Error("Файл не соответствует шаблону");
  }

  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("Файл не соответствует шаблону");
  }

  const worksheet = workbook.Sheets[firstSheetName];

  const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: "",
    raw: false,
  });

  if (rows.length === 0 || !Array.isArray(rows[0])) {
    throw new Error("Файл не соответствует шаблону");
  }

  const headers = rows[0].map((value) =>
    normalizeHeader(String(value ?? "")),
  );

  const expectedHeaders = EXCEL_HEADERS.map(normalizeHeader);

  const validHeaders =
    headers.length === expectedHeaders.length &&
    expectedHeaders.every(
      (header, index) => headers[index] === header,
    );

  if (!validHeaders) {
    throw new Error("Файл не соответствует шаблону");
  }

  const grouped = new Map<string, ParticipantInput>();

  for (let index = 1; index < rows.length; index++) {
    const row = rows[index];

    const childName = String(row[0] ?? "").trim();
    const parentName = String(row[1] ?? "").trim();
    const parentPhone = String(row[2] ?? "").trim();

    const hasExtraData = row
      .slice(3)
      .some((value) => String(value ?? "").trim() !== "");

    if (hasExtraData) {
      throw new Error("Файл не соответствует шаблону");
    }

    if (!childName && !parentName && !parentPhone) {
      continue;
    }

    if (!childName) {
      throw new Error(
        `В строке ${index + 1} не указано ФИО ребенка.`,
      );
    }

    const key = childName.toLocaleLowerCase("ru-RU");

    let participant = grouped.get(key);

    if (!participant) {
      participant = {
        childName,
        parents: [],
      };

      grouped.set(key, participant);
    }

    if (parentName || parentPhone) {
      const duplicate = participant.parents.some(
        (parent) =>
          parent.fullName === parentName &&
          parent.phone === parentPhone,
      );

      if (!duplicate) {
        participant.parents.push({
          fullName: parentName,
          phone: parentPhone,
        });
      }
    }
  }

  const participants = [...grouped.values()];

  if (participants.length === 0) {
    throw new Error(
      "В шаблоне отсутствуют данные о детях.",
    );
  }

  return participants;
}

function toEditorForm(participant: Participant): EditorForm {
  return {
    childName: participant.childName,
    parents: participant.parents.length
      ? participant.parents.map(({ fullName, phone }) => ({
          fullName,
          phone,
        }))
      : [{ ...emptyParent }],
  };
}

function GroupsPage() {
  const { groupId: routeGroupId } = useParams<{ groupId: string }>();
  const groupId = routeGroupId ?? "demo";
  const navigate = useNavigate();

  const [group, setGroup] = useState<GroupData>({
    name: "",
    participants: [],
  });

  const [groupName, setGroupName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
  const [savingAndExit, setSavingAndExit] = useState(false);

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
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : "Не удалось загрузить список.",
          );
        }
      })
      .finally(() => {
        if (isActive) setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [groupId]);

  const selectedParticipant =
    group.participants.find((item) => item.id === selectedId) ?? null;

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

  function updateParent(
    index: number,
    field: keyof ParentForm,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      parents: current.parents.map((parent, parentIndex) =>
        parentIndex === index
          ? { ...parent, [field]: value }
          : parent,
      ),
    }));
  }

  async function handleSaveParticipant(
    event: FormEvent<HTMLFormElement>,
  ) {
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
      }))
      .filter((parent) => parent.fullName || parent.phone);

    const input: ParticipantInput = {
      childName,
      parents,
    };

    setSaving(true);

    try {
      if (editingId) {
        await groupParticipantsApi.updateParticipant(
          groupId,
          editingId,
          input,
        );
      } else {
        const created = await groupParticipantsApi.createParticipant(
          groupId,
          input,
        );

        setSelectedId(created.id);
      }

      const updatedGroup = await groupParticipantsApi.getGroup(groupId);

      setGroup(updatedGroup);

      if (editingId) {
        setSelectedId(editingId);
      }

      setEditorOpen(false);
    } catch (err) {
      setEditorError(
        err instanceof Error
          ? err.message
          : "Не удалось сохранить участника.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveParticipant() {
    if (!confirmRemoveId) return;

    setRemoving(true);
    setError("");

    try {
      await groupParticipantsApi.deleteParticipant(
        groupId,
        confirmRemoveId,
      );

      setGroup(await groupParticipantsApi.getGroup(groupId));

      if (selectedId === confirmRemoveId) {
        setSelectedId(null);
      }

      setConfirmRemoveId(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось убрать ребёнка из группы.",
      );
    } finally {
      setRemoving(false);
    }
  }

  async function handleExcelFile(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const inputElement = event.currentTarget;
    const file = inputElement.files?.[0];

    if (!file) return;

    setImporting(true);
    setError("");

    try {
      const importedParticipants = parseExcelFile(
        await file.arrayBuffer(),
      );

      await groupParticipantsApi.importParticipants(
        groupId,
        importedParticipants,
      );

      setGroup(await groupParticipantsApi.getGroup(groupId));
      setFileName(file.name);
      setSelectedId(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Файл не соответствует шаблону",
      );
    } finally {
      setImporting(false);
      inputElement.value = "";
    }
  }

  async function handleSaveAndExit() {
    const name = groupName.trim();

    setSavingAndExit(true);
    setError("");

    try {
      if (name !== group.name) {
        if (!name) {
          throw new Error("Введите название группы.");
        }

        await groupParticipantsApi.updateGroupName(groupId, name);

        setGroup((current) => ({
          ...current,
          name,
        }));
      }

      navigate("/groups");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось сохранить группу.",
      );
    } finally {
      setSavingAndExit(false);
    }
  }

  return (
    <div className="group-page">
      <header className="group-topbar">
        <nav className="group-breadcrumbs" aria-label="Навигация">
          <Link to="/groups">Группы</Link>
          <span aria-hidden="true">‹</span>
          <p>{loading ? "Загрузка..." : group.name || "Без названия"}</p>
        </nav>
      </header>

      <main className="group-card">
        <div className="group-name-row">
          <div className="group-name-field">
            <label htmlFor="group-name">Название</label>
            <input
              id="group-name"
              type="text"
              placeholder="Введите название"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="primary-button download-template-button"
            onClick={downloadExcelTemplate}
          >
            Скачать шаблон
          </button>

          <button
            type="button"
            className="primary-button save-exit-button"
            onClick={handleSaveAndExit}
            disabled={loading || savingAndExit || saving || importing || removing}
          >
            {savingAndExit ? "Сохранение..." : "Сохранить и выйти"}
          </button>
        </div>

        <div className="excel-field">
          <div className="excel-label-row">
            <span className="field-label">Загрузите Excel-файл</span>

            <span className="excel-info">
              i
              <span className="excel-info-tooltip">
                Для импорта принимаются файлы Excel в формате .xlsx или .xls,
                заполненные по установленному шаблону. В таблице должны быть
                ровно три столбца в следующем порядке: «ФИО ребенка»,
                «ФИО родителей», «Телефоны родителей». Если у ребенка несколько
                родителей, каждый родитель указывается в отдельной строке,
                при этом ФИО ребенка повторяется. Не изменяйте названия и порядок
                столбцов. Скачать правильный шаблон можно кнопкой «Скачать шаблон».
                Если структура файла не соответствует шаблону, импорт не выполнится.
              </span>
            </span>
          </div>

          <label className={`excel-dropzone ${importing ? "is-disabled" : ""}`}>
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={importing}
              onChange={handleExcelFile}
            />
            <span>
              {importing ? "Загрузка файла..." : fileName || "Выбрать файл"}
            </span>
          </label>
        </div>

        {error && (
          <p className="group-error" role="alert">
            {error}
          </p>
        )}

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
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {group.participants.length === 0 ? (
                    <tr>
                      <td className="empty-table" colSpan={4}>
                        Пока нет добавленных детей
                      </td>
                    </tr>
                  ) : (
                    group.participants.map((participant) => {
                      const parents = participant.parents.length
                        ? participant.parents
                        : [
                            {
                              id: `${participant.id}-empty`,
                              fullName: "",
                              phone: "",
                            },
                          ];

                      return parents.map((parent, index) => (
                        <tr
                          key={`${participant.id}-${parent.id}`}
                          className={
                            selectedId === participant.id
                              ? "is-selected"
                              : ""
                          }
                          onClick={() => setSelectedId(participant.id)}
                          aria-selected={selectedId === participant.id}
                        >
                          {index === 0 && (
                            <td
                              className="child-name-cell"
                              rowSpan={parents.length}
                            >
                              {participant.childName}
                            </td>
                          )}

                          <td>{parent.fullName || "—"}</td>
                          <td>{parent.phone || "—"}</td>

                          {index === 0 && (
                            <td
                              className="remove-cell"
                              rowSpan={parents.length}
                            >
                              <button
                                type="button"
                                className="remove-icon-button"
                                aria-label={`Удалить ${participant.childName}`}
                                title="Удалить ребёнка"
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
            <button
              type="button"
              className="primary-button"
              onClick={openAddDialog}
            >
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
          <form
            className="dialog-card participant-dialog"
            onSubmit={handleSaveParticipant}
          >
            <h2>
              {editingId ? "Изменить данные ребёнка" : "Добавить ребёнка"}
            </h2>

            <label className="dialog-field">
              <span>ФИО ребёнка</span>
              <input
                autoFocus
                value={form.childName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    childName: event.target.value,
                  }))
                }
                placeholder="Введите ФИО ребёнка"
                required
              />
            </label>

            <div className="parents-editor-heading">
              <h3>Родители</h3>
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    parents: [...current.parents, { ...emptyParent }],
                  }))
                }
              >
                + Добавить родителя
              </button>
            </div>

            {form.parents.map((parent, index) => (
              <div className="parent-editor" key={index}>
                <div className="dialog-field">
                  <label htmlFor={`parent-name-${index}`}>
                    ФИО родителя
                  </label>
                  <input
                    id={`parent-name-${index}`}
                    value={parent.fullName}
                    onChange={(event) =>
                      updateParent(index, "fullName", event.target.value)
                    }
                    placeholder="Введите ФИО"
                  />
                </div>

                <div className="dialog-field">
                  <label htmlFor={`parent-phone-${index}`}>
                    Телефон
                  </label>
                  <input
                    id={`parent-phone-${index}`}
                    type="tel"
                    inputMode="tel"
                    pattern="7[0-9]{10}"
                    minLength={11}
                    maxLength={11}
                    title="Введите российский номер: 7 и ещё 10 цифр"
                    value={parent.phone}
                    onChange={(event) =>
                      updateParent(index, "phone", event.target.value)
                    }
                    placeholder="79990000000"
                  />
                </div>

                {form.parents.length > 1 && (
                  <button
                    type="button"
                    className="text-button danger-text-button"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        parents: current.parents.filter(
                          (_, parentIndex) => parentIndex !== index,
                        ),
                      }))
                    }
                  >
                    Удалить родителя
                  </button>
                )}
              </div>
            ))}

            {editorError && (
              <p className="group-error" role="alert">
                {editorError}
              </p>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setEditorOpen(false)}
                disabled={saving}
              >
                Отмена
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving ? "Сохранение..." : "Сохранить"}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmRemoveId && (
        <div className="dialog-backdrop">
          <div
            className="dialog-card remove-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-title"
          >
            <h2 id="remove-title">Убрать ребенка из группы?</h2>

            <p>
              Ребёнок исчезнет из списка и не будет предлагаться для новых
              сборов. История, долги и участие в текущих сборах сохранятся.
              Возврат не создаётся, долг не списывается.
            </p>

            <div className="dialog-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setConfirmRemoveId(null)}
                disabled={removing}
              >
                Отмена
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={handleRemoveParticipant}
                disabled={removing}
              >
                {removing ? "Удаляем..." : "Да, удалить"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GroupsPage;