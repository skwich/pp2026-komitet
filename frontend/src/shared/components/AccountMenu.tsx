
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  getCurrentUser,
  logoutUser,
  type User,
} from "../api/auth";

import "../../css/AccountMenu.css";

function AccountMenu() {
  const [user, setUser] = useState<User | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState("");

  const accountRef = useRef<HTMLDivElement>(null);

  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;

    async function loadUser() {
      try {
        const response = await getCurrentUser();

        if (isMounted) {
          setUser(response.user);
        }
      } catch {
        if (isMounted) {
          navigate("/login", { replace: true });
        }
      }
    }

    loadUser();

    return () => {
      isMounted = false;
    };
  }, [navigate]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  async function handleLogout() {
    setError("");
    setIsLoggingOut(true);

    try {
      await logoutUser();

      navigate("/login", { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось выйти из аккаунта."
      );

      setIsLoggingOut(false);
    }
  }

  return (
    <div className="account-menu" ref={accountRef}>
      <button
        type="button"
        className="account-button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <svg
          className="account-icon"
          xmlns="http://www.w3.org/2000/svg"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
        </svg>

        <span className="account-name">
          {user?.full_name ?? "Аккаунт"}
        </span>

        <svg
          className={`account-chevron ${isOpen ? "account-chevron-open" : ""}`}
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen && (
        <div className="account-dropdown">
          <button
            type="button"
            className="account-notifications"
            onClick={() => {
              setIsOpen(false);
              navigate("/notifications");
            }}
          >
            Уведомления
          </button>
          {error && (
            <p className="account-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className="account-logout"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? "Выход..." : "Выйти из аккаунта"}
          </button>
        </div>
      )}
    </div>
  );
}

export default AccountMenu;