import { Link } from "react-router-dom";
import HangingLights from "./HangingLights.jsx";
import ThemeToggle from "../layout/ThemeToggle.jsx";
import "./landing.css";

// The frame of the login and register pages. The outer ".landing" element is what the landing
// styles are scoped to (see landing.css), so they cannot leak into the rest of the site.
export default function AuthLayout({ title, lead, children }) {
  return (
    <div className="landing">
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
    </div>
  );
}
