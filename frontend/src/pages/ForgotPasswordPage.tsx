import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import "../css/LoginPage.css";

/**
 * Демонстрационная форма восстановления пароля по номеру телефона.
 * SMS-отправка и фактическое изменение пароля пока не подключены.
 */
export default function ForgotPasswordPage() {
  const [phone, setPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (newPassword !== confirmPassword) {
      setError("Пароли не совпадают.");
      return;
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1 className="login-title">Восстановление пароля</h1>

        <div className="login-field">
          <label className="login-label" htmlFor="recovery-phone">
            Номер телефона
          </label>
          <input
            id="recovery-phone"
            className="login-input"
            type="tel"
            placeholder="79990000000"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            inputMode="tel"
            pattern="7[0-9]{10}"
            minLength={11}
            maxLength={11}
            title="Введите российский номер: 7 и ещё 10 цифр"
            autoComplete="tel"
            required
          />
        </div>

        <div className="login-field">
          <label className="login-label" htmlFor="recovery-new-password">
            Новый пароль
          </label>
          <input
            id="recovery-new-password"
            className="login-input"
            type="password"
            placeholder="Введите новый пароль"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>

        <div className="login-field">
          <label className="login-label" htmlFor="recovery-confirm-password">
            Повторите новый пароль
          </label>
          <input
            id="recovery-confirm-password"
            className="login-input"
            type="password"
            placeholder="Повторите новый пароль"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <p className="login-info" role="status">
            {notice}
          </p>
        )}

        <button className="login-button" type="submit">
          Сбросить пароль
        </button>

        <Link className="login-back-link" to="/login">
          Вернуться ко входу
        </Link>
      </form>
    </div>
  );
}
