import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { loginUser } from "../shared/api/auth";

import "../css/LoginPage.css";

function LoginPage() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setIsSubmitting(true);

    try {
      const response = await loginUser({
        phone,
        password,
      });

      navigate(response.redirect_to);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось выполнить вход.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1 className="login-title">ВХОД</h1>

        <div className="login-field">
          <label className="login-label">Номер телефона</label>
          <input
            className="login-input"
            type="tel"
            placeholder="79990000000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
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
          <label className="login-label">Пароль</label>
          <input
            className="login-input"
            type="password"
            placeholder="Введите пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <div className="login-forgot-row">
            <Link className="login-forgot-link" to="/forgot-password">
              Забыли пароль?
            </Link>
          </div>
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button className="login-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Выполняется вход..." : "Войти"}
        </button>

        <p className="login-footer">
          Нет аккаунта?
          <Link className="login-link" to="/registration">
            Зарегистрироваться
          </Link>
        </p>
      </form>
    </div>
  );
}

export default LoginPage;
