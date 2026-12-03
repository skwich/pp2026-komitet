import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

//Это временная заглушка, а не метод, её потом удалить, как и этот комментарий
import { getMyChildren } from "../shared/api/GetChildren";

import "../css/LoginPage.css";
import "../css/SectionsPage.css";

function SectionSelection() {
  const [hasChildren, setHasChildren] = useState(false);

  useEffect(() => {
    getMyChildren()
      .then((children) => setHasChildren(children.length > 0))
      .catch(() => setHasChildren(false));
  }, []);

  return (
    <div className="login-page">
      <div className="login-card sections-card">
        <h1 className="login-title sections-title">ВЫБОР РАЗДЕЛА</h1>

        <Link className="section-button" to="/groups">
          Группы
        </Link>

        <Link className="section-button" to="/fundraisings">
          Сборы
        </Link>

        {hasChildren ? (
          <Link className="section-button" to="/my-children">
            Мои дети
          </Link>
        ) : (
          <button className="section-button" type="button" disabled>
            Мои дети
          </button>
        )}
      </div>
    </div>
  );
}

export default SectionSelection;
