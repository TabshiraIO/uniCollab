import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import dusk from "../assets/landing/dusk.jpg";
import studyDesk from "../assets/landing/study-desk.jpg";
import FeatureCarousel from "../components/landing/FeatureCarousel.jsx";
import ThemeToggle from "../components/layout/ThemeToggle.jsx";
import "../components/landing/landing.css";

const NAV = [
  ["Features", "#features"],
];

function Nav() {
  return (
    <header className="nav">
      <div className="container nav-row">
        <a className="wordmark" href="#top">UniCollab</a>
        <nav aria-label="Primary" className="nav-links">
          {NAV.map(([label, href]) => (
            <a key={href} href={href}>{label}</a>
          ))}
        </nav>
        <ThemeToggle />
        <Link className="btn btn-quiet btn-sm" to="/login">Log in</Link>
        <Link className="btn btn-primary btn-sm" to="/register">Create account</Link>
      </div>
    </header>
  );
}

function PdfScreen({ glass }) {
  return (
    <div className={"screen pdf" + (glass ? " glass" : "")}>
      <div className="pdf-page">
        <p className="muted small">SWE 327: Software Engineering, Final Materials</p>
        <h3>4.1 SOLID Design Principles</h3>
        <p>
          SOLID represents five fundamental principles of object-oriented software design.{" "}
          <mark className="hl-a">They help developers create maintainable, flexible, and extensible applications.</mark>
        </p>
        <p>
          From Single Responsibility to Dependency Inversion, each principle encourages better software architecture.{" "}
          <mark className="hl-b">Remember: Good design makes software easier to maintain, extend, and test.</mark>
        </p>
      </div>
      <aside className="pdf-notes" aria-label="Annotations">
        <div className="pdf-note">
          <p className="small muted">Student A, Final</p>
          <p>Important concept for software design.</p>
        </div>
        <div className="pdf-note">
          <p className="small muted">Student B, Final</p>
          <p>Explore Singleton, Bridge, and Adapter patterns. Understand how design principles influence real-world software architecture.</p>
        </div>
      </aside>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  return (
    // The ".landing" wrapper is what landing.css is scoped to.
    <div className="landing">
      <Nav />
      <main id="top">
        <section className="hero">
          <div className="hero-media">
            <img src={dusk} alt="A study desk by a window at dusk, with a lamp, a notebook and an iced coffee" />
            <div className="hero-scrim" />
          </div>
          <div className="container grid">
            <div className="copy">
              <h1>Study together, not alone.</h1>
              <p className="lead">
                Share notes, annotate PDFs, write assignments live and prepare for exams.
              </p>
              <div className="actions">
                <Link className="btn btn-primary" to="/register">Create account</Link>
                <a className="btn btn-quiet" href="#features">See the features</a>
              </div>
            </div>
            <div className="slot"><PdfScreen glass /></div>
          </div>
        </section>

        <FeatureCarousel />

        <section className="section join" id="join">
          <div className="join-media" aria-hidden="true">
            <img src={studyDesk} alt="" />
            <div className="join-scrim" />
          </div>
          <div className="container">
            <div className="join-card">
              <h2>Start with one course.</h2>
              <form className="signup" onSubmit={(e) => { e.preventDefault(); navigate("/register", { state: { email } }); }}>
                <label htmlFor="email">University email</label>
                <div className="signup-row">
                  <input id="email" type="email" placeholder="name@university.edu" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <button type="submit" className="btn btn-primary">Create account</button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container">
          <a className="wordmark" href="#top">UniCollab</a>
          <nav aria-label="Footer" className="footer-links">
            {NAV.map(([label, href]) => <a key={href} href={href}>{label}</a>)}
          </nav>
        </div>
      </footer>
    </div>
  );
}