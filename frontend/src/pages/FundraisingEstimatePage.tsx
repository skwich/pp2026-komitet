import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import editIcon from "../assets/icons/edit.svg";
import deleteIcon from "../assets/icons/delete.svg";
import { getFundraising, getParticipants } from "../shared/api/FundraisingCard";
import type { FundraisingParticipant } from "../shared/api/FundraisingCard";
import * as API from "../shared/api/FundraisingEstimate";
import "../css/FundraisingEstimatePage.css";

const amountColumns: { key: keyof API.EstimateAmounts; label: string }[] = [
  { key: "planned", label: "План, ₽" },
  { key: "per_child", label: "На ребёнка, ₽" },
  { key: "per_accompanying_adult", label: "Со взрослого сопровождающего, ₽" },
  { key: "per_accompanying_child", label: "С ребёнка сопровождающего, ₽" },
];

export default function FundraisingEstimatePage() {
  const { id = "" } = useParams();
  return <EstimatePage key={id} id={id} />;
}

function EstimatePage({ id }: { id: string }) {
  const [title, setTitle] = useState<string>();
  const [estimate, setEstimate] = useState<API.FundraisingEstimate>();
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [participants, setParticipants] = useState<FundraisingParticipant[]>();
  const [participantError, setParticipantError] = useState(false);
  const [editor, setEditor] = useState<API.EstimateItem | "new">();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const cardPath = `/fundraisings/${id}`;

  useEffect(() => {
    let cancelled = false;

    getFundraising(id)
      .then(({ title }) => {
        if (!cancelled) setTitle(title);
      })
      .catch(() => {});

    async function loadParticipants() {
      const results: FundraisingParticipant[] = [];
      let page = 1;
      while (!cancelled) {
        const response = await getParticipants(id, page);
        if (cancelled) return;
        results.push(...response.results);
        if (!response.next) {
          setParticipants(results);
          return;
        }
        page += 1;
      }
    }

    loadParticipants().catch(() => {
      if (!cancelled) setParticipantError(true);
    });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    API.getEstimate(id, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setEstimate(data);
        setLoadError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (editor && dialog && !dialog.open) dialog.showModal();
  }, [editor]);

  function openEditor(next: API.EstimateItem | "new") {
    setError("");
    setNotice("");
    setEditor(next);
  }

  function closeEditor() {
    dialogRef.current?.close();
    setEditor(undefined);
    setError("");
  }

  async function submitChange(request: () => Promise<void>, onSuccess: () => void, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request();
      onSuccess();
      setNotice(message);
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось сохранить изменения");
    } finally {
      setBusy(false);
    }
  }

  function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title")).trim();
    if (!title) {
      setError("Введите название статьи");
      return;
    }
    const input: API.ExpenseInput = {
      title,
      division_rule: fields.get("division_rule") as API.ExpenseInput["division_rule"],
      planned: String(fields.get("planned")).replace(",", "."),
    };
    void submitChange(
      () => editor === "new" ? API.addExpense(id, input) : API.updateExpense(id, editor.id, input),
      closeEditor,
      "Статья сохранена",
    );
  }

  function saveDiscount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const reason = String(fields.get("reason")).trim();
    void submitChange(
      () => API.applyDiscount(id, {
        participant_id: String(fields.get("participant_id")),
        amount: String(fields.get("amount")).replace(",", "."),
        reason,
      }),
      () => form.reset(),
      "Скидка применена",
    );
  }

  const item = editor === "new" ? undefined : editor;
  const status = loadError
    ? "Не удалось загрузить смету"
    : estimate ? "Статьи затрат ещё не добавлены" : "Загрузка сметы…";

  return (
    <div className="estimate-page">
      <nav className="estimate-breadcrumbs" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span aria-hidden="true">‹</span>
        <Link to="/fundraisings">Сборы</Link>
        <span aria-hidden="true">‹</span>
        <Link to={cardPath}>
          {title ?? "Карточка сбора"}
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
          <button type="button" disabled={busy} onClick={() => openEditor("new")}>
            + Добавить статью
          </button>
        </div>

        {error && !editor && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {editor && (
          <dialog
            ref={dialogRef}
            className="estimate-editor"
            aria-labelledby="estimate-editor-heading"
            onCancel={(event) => {
              event.preventDefault();
              if (!busy) closeEditor();
            }}
          >
            <form onSubmit={saveExpense} aria-labelledby="estimate-editor-heading">
              <h2 id="estimate-editor-heading">{item ? "Редактирование статьи" : "Новая статья"}</h2>
              {error && <p role="alert">{error}</p>}
              <fieldset disabled={busy}>
                <label>
                  Статья затрат
                  <input name="title" defaultValue={item?.title} required />
                </label>
                <label>
                  Правило деления
                  <select name="division_rule" defaultValue={item?.division_rule}>
                    {Object.entries(API.divisionRules).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="estimate-reason">
                  План, ₽
                  <input name="planned" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={item?.planned ?? ""} required />
                </label>
                <button type="submit">Сохранить</button>
                <button type="button" onClick={closeEditor}>Отмена</button>
              </fieldset>
            </form>
          </dialog>
        )}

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
              {estimate?.items.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.title}</th>
                  <td>{API.divisionRules[row.division_rule] ?? row.division_rule}</td>
                  {amountColumns.map(({ key }) => <td key={key}>{row[key] ?? "—"}</td>)}
                  <td>
                    <div className="estimate-row-actions">
                      <button
                        type="button"
                        aria-label={`Изменить статью «${row.title}»`}
                        title="Изменить"
                        disabled={busy}
                        onClick={() => openEditor(row)}
                      >
                        <img src={editIcon} alt="" width={22} height={22} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Удалить статью «${row.title}»`}
                        title="Удалить"
                        disabled={busy || editor !== undefined}
                        onClick={() => {
                          if (window.confirm(`Удалить статью «${row.title}»?`)) {
                            void submitChange(() => API.deleteExpense(id, row.id), () => {}, "Статья удалена");
                          }
                        }}
                      >
                        <img src={deleteIcon} alt="" width={22} height={22} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {(loadError || !estimate?.items.length) && (
                <tr>
                  <td colSpan={amountColumns.length + 3} className="estimate-status" role="status">
                    {status}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Итого</th>
                <td />
                {amountColumns.map(({ key }) => <td key={key}>{estimate?.totals[key] ?? "—"}</td>)}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <form onSubmit={saveDiscount} aria-labelledby="estimate-conditions">
          <h2 id="estimate-conditions">Индивидуальные условия</h2>
          {participantError && <p role="alert">Не удалось загрузить участников сбора</p>}
          <fieldset disabled={busy}>
            <label>
              Ребёнок
              <select name="participant_id" defaultValue="" required disabled={!participants?.length}>
                <option value="">
                  {participantError ? "Список недоступен" : participants?.length ? "Выберите ребёнка" : participants ? "Участников нет" : "Загрузка…"}
                </option>
                {participants?.map(({ id, child_name }) => (
                  <option value={id} key={id}>{child_name}</option>
                ))}
              </select>
            </label>
            <label>
              Скидка, ₽
              <input name="amount" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" required />
            </label>
            <label className="estimate-reason">
              Причина (необязательно)
              <input name="reason" />
            </label>
            <button type="submit" disabled={!participants?.length}>Применить</button>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
