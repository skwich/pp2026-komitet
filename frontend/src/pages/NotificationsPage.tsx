import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getNotifications, markNotificationRead } from "../shared/api/Notifications";
import type { AppNotification } from "../shared/api/Notifications";
import "../css/NotificationsPage.css";
import { formatDateTimeRu } from "../shared/lib/dateUtils";

export default function NotificationsPage() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getNotifications(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setItems(data);
          setError("");
        }
      },
      (failure) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Не удалось загрузить уведомления.");
      },
    ).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function markRead(item: AppNotification) {
    if (item.read_at || busyId !== null) return;
    setBusyId(item.id);
    try {
      await markNotificationRead(item.id);
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось отметить уведомление прочитанным.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="notifications-page">
      <section className="notifications-card">
        <header className="notifications-header">
          <div>
            <p className="notifications-eyebrow">Личный кабинет</p>
            <h1>Уведомления</h1>
          </div>
          <Link to="/section-selection" className="notifications-home-link">На главную</Link>
        </header>
        {error && <p className="notifications-message notifications-message--error" role="alert">{error}</p>}
        {loading ? <p className="notifications-empty" role="status">Загрузка уведомлений…</p> : items.length === 0 ? <p className="notifications-empty">Уведомлений пока нет.</p> : (
          <div className="notification-list">
            {items.map((item) => (
              <article key={item.id} className="notification-item">
                <h2>{item.title}</h2>
                <p>{item.message}</p>
                <p className="notification-date"><time dateTime={item.created_at}>{formatDateTimeRu(item.created_at)}</time></p>
                <div className="notification-actions">
                  {item.fundraising_id && <Link to="/my-children">Мои сборы</Link>}
                  {!item.read_at ? <button type="button" disabled={busyId !== null} onClick={() => void markRead(item)}>{busyId === item.id ? "Сохранение…" : "Отметить прочитанным"}</button> : <span className="notification-read">Прочитано</span>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
