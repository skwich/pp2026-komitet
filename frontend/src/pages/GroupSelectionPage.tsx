import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { groupsApi } from "../shared/api/GroupsList";
import type { GroupSummary } from "../shared/api/GroupsList";
import "../css/GroupSelectionPage.css";

function GroupSelectionPage() {
  const navigate = useNavigate();

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;

    groupsApi
      .getGroups()
      .then((data) => {
        if (isActive) setGroups(data);
      })
      .catch((err: unknown) => {
        if (isActive) {
          setError(err instanceof Error ? err.message : "Не удалось загрузить группы.");
        }
      })
      .finally(() => {
        if (isActive) setLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  async function handleCreateGroup() {
    setCreating(true);
    setError("");

    try {
      const group = await groupsApi.createGroup();
      navigate(`/groups/${group.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать группу.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <nav className="navigation-list" aria-label="Навигация">
        <Link to="/section-selection">Главная</Link>
        <span className="navigation-sep" aria-hidden="true">‹</span>
        <span className="navigation-current" aria-current="page">Группы</span>
      </nav>
      <div className="group-select-page">
        <div className="group-select-card">
          <h1 className="group-select-title">ВЫБОР ГРУППЫ</h1>

          {error && (
            <p className="group-select-error" role="alert">
              {error}
            </p>
          )}

          <div className="group-select-grid">
            <button
              type="button"
              className="group-option group-option-new"
              onClick={handleCreateGroup}
              disabled={creating}
            >
              <span className="group-option-text">
                <span className="group-option-name">
                  {creating ? "Создаём..." : "Новая группа"}
                </span>
                <span className="group-option-note">Создайте новую группу</span>
              </span>
              <span className="group-option-arrow" aria-hidden="true">
                ›
              </span>
            </button>

            {groups.map((group) => (
              <Link key={group.id} className="group-option" to={`/groups/${group.id}`}>
                <span className="group-option-text">
                  <span className="group-option-name">{group.name || "Без названия"}</span>
                  <span className="group-option-note">
                    Участников: {group.participantsCount}
                  </span>
                </span>
                <span className="group-option-arrow" aria-hidden="true">
                  ›
                </span>
              </Link>
            ))}
          </div>

          {loading && <p className="group-select-message">Загрузка групп...</p>}
        </div>
      </div>
    </div>
  );
}

export default GroupSelectionPage;