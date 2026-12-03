import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { registerUser, type Role } from "../shared/api/auth";

import "../css/LoginPage.css";
import "../css/RegistrationPage.css";

function RegisterPage() {
  const [role, setRole] = useState<Role>("parent");

  const [fullName, setFullName] = useState("");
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
      const response = await registerUser({
        role,
        full_name: fullName,
        phone,
        password,
      });

      navigate(response.redirect_to);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось зарегистрироваться.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1 className="login-title register-title">РЕГИСТРАЦИЯ</h1>

        <div className="role-tabs">
          <button
            type="button"
            className={
              role === "parent" ? "role-tab role-tab-active" : "role-tab"
            }
            onClick={() => setRole("parent")}
          >
            Родитель
          </button>
          <button
            type="button"
            className={
              role === "treasurer" ? "role-tab role-tab-active" : "role-tab"
            }
            onClick={() => setRole("treasurer")}
          >
            Казначей
          </button>
        </div>

        <div className="login-field">
          <label className="login-label" htmlFor="register-fullname">
            ФИО
          </label>
          <input
            id="register-fullname"
            className="login-input"
            type="text"
            placeholder="Введите ФИО"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            required
          />
        </div>

        <div className="login-field">
          <label className="login-label" htmlFor="register-phone">
            Номер телефона
          </label>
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
          <label className="login-label" htmlFor="register-password">
            Пароль
          </label>
          <input
            id="register-password"
            className="login-input"
            type="password"
            placeholder="Придумайте пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <button className="login-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Выполняется регистрация..." : "Зарегистрироваться"}
        </button>

        <p className="login-footer">
          Уже есть аккаунт?
          <Link className="login-link" to="/login">
            Войти
          </Link>
        </p>
      </form>
    </div>
  );
}

export default RegisterPage;
