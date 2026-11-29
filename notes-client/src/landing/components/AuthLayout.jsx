import { Link } from "react-router-dom";
import HangingLights from "../HangingLights.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

export default function AuthLayout({ title, lead, children }) {
  return (
    <div className="auth">
      <div className="auth-lights" aria-hidden="true">
        <HangingLights minLen={80} spread={0.55} trackWindow />
      </div>
      <header className="auth-nav">
        <div className="container nav-row">
          <Link className="wordmark" to="/">UniCollab</Link>
          <div className="auth-nav-end"><ThemeToggle /></div>
        </div>
      </header>
      <main className="auth-main">
        <div className="auth-copy">
          <h1>{title}</h1>
          <p className="lead">{lead}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
