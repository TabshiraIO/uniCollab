import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/landing/AuthLayout.jsx";
import TextField from "../components/landing/TextField.jsx";
import Ring from "../components/landing/Ring.jsx";
import { login } from "../api/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter your university email.";
    if (!form.password) e.password = "Enter your password.";
    return e;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await login({ email: form.email.trim(), password: form.password });
      navigate("/dashboard"); // after login, open the Dashboard page
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Welcome back." lead="Your groups, notes and annotations are where you left them.">
      <Ring size={340} formWidth={260}>
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <TextField label="University email" name="email" type="email" autoComplete="email" placeholder="University email"
          value={form.email} onChange={set("email")} error={errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password"
          value={form.password} onChange={set("password")} error={errors.password} />
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
        <p className="auth-switch muted">New to UniCollab? <Link to="/register">Create account</Link></p>
      </form>
      </Ring>
    </AuthLayout>
  );
}
