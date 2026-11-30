import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/landing/AuthLayout.jsx";
import TextField from "../components/landing/TextField.jsx";
import Ring from "../components/landing/Ring.jsx";
import { register } from "../api/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({
    name: "",
    email: location.state?.email ?? "", // carried over from the landing page form
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Enter your full name.";
    if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter a valid university email.";
    if (form.password.length < 8) e.password = "Use at least 8 characters.";
    if (form.confirm !== form.password) e.confirm = "The passwords don't match.";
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
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      navigate("/login");
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Start with one course." lead="Use your university email. Once you're in, join a group with an invite link or code.">
      <Ring size={400} formWidth={280}>
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <TextField label="Full name" name="name" autoComplete="name"
          value={form.name} onChange={set("name")} error={errors.name} />
        <TextField label="University email" name="email" type="email" autoComplete="email" placeholder="University email"
          value={form.email} onChange={set("email")} error={errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="new-password"
          value={form.password} onChange={set("password")} error={errors.password} />
        <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password"
          value={form.confirm} onChange={set("confirm")} error={errors.confirm} />
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating account..." : "Create account"}</button>
        <p className="auth-switch muted">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
      </Ring>
    </AuthLayout>
  );
}
