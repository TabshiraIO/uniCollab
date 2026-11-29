import { useEffect, useRef, useState } from "react";
import HangingLights from "../HangingLights.jsx";

const AUTO_MS = 3500;

const FEATURES = [
  { title: "Exam Mode", body: "AI topics, practice questions and a revision plan." },
  { title: "PDF Workspace", body: "Highlight and comment together, live." },
  { title: "Collaborative editor", body: "Write assignments together, with version history." },
  { title: "Library and groups", body: "Private, Group or Public uploads." },
  { title: "Dashboard", body: "Your groups, materials and study partners." },
  { title: "Public Space", body: "Resources shared by every student." },
];

export default function FeatureCarousel() {
  const regionRef = useRef(null);
  const trackRef = useRef(null);
  const drag = useRef(null);
  const suppressClick = useRef(false);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [reduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const n = FEATURES.length;

  const goTo = (i) => {
    const t = trackRef.current;
    const card = t && t.children[i];
    if (!card) return;
    t.scrollTo({ left: card.offsetLeft, behavior: reduce ? "auto" : "smooth" });
  };

  const nearest = () => {
    const t = trackRef.current;
    let best = 0, bestD = Infinity;
    Array.from(t.children).forEach((c, i) => {
      const d = Math.abs(c.offsetLeft - t.scrollLeft);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  };

  // keep the dots in step with whatever the track is showing (swipe, drag, buttons, auto)
  useEffect(() => {
    const t = trackRef.current;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setActive(nearest()));
    };
    t.addEventListener("scroll", onScroll, { passive: true });
    return () => { t.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  // only run the auto-advance while the carousel is on screen
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(regionRef.current);
    return () => io.disconnect();
  }, []);

  // after a few idle seconds, go to the next card. Any slide restarts the wait.
  useEffect(() => {
    if (reduce || paused || !visible) return;
    const id = setTimeout(() => goTo((active + 1) % n), AUTO_MS);
    return () => clearTimeout(id);
  }, [active, paused, visible, reduce]);

  const onPointerDown = (e) => {
    setPaused(true);
    if (e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button, a, input")) return;
    drag.current = { x: e.clientX, left: trackRef.current.scrollLeft, start: nearest(), moved: false };
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true;
      trackRef.current.classList.add("dragging");
      trackRef.current.setPointerCapture(e.pointerId);
    }
    if (d.moved) trackRef.current.scrollLeft = d.left - dx;
  };

  const endPointer = (e) => {
    const d = drag.current;
    drag.current = null;
    setPaused(false);
    if (!d || !d.moved) return;
    const t = trackRef.current;
    t.classList.remove("dragging");
    suppressClick.current = true;
    const dx = e.clientX - d.x;
    let target = nearest();
    if (dx < -40) target = Math.min(d.start + 1, n - 1);
    else if (dx > 40) target = Math.max(d.start - 1, 0);
    goTo(target);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.min(active + 1, n - 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.max(active - 1, 0)); }
  };

  return (
    <section className="section features" id="features" ref={regionRef}>
      <div className="fc-lights" aria-hidden="true">
        <HangingLights minLen={20} spread={0.62} trackWindow />
      </div>
      <div className="container">
        <h2>Features</h2>
        <div
          className="fc"
          role="region"
          aria-roledescription="carousel"
          aria-label="Features"
          onFocus={() => setPaused(true)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
        >
          <div
            className="fc-track"
            ref={trackRef}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
          >
            {FEATURES.map((f, i) => (
              <article
                className={"fcard" + (i === active ? " is-active" : "")}
                key={f.title}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${n}`}
              >
                <p className="small muted">{i + 1} of {n}</p>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </article>
            ))}
          </div>
          <div className="fc-controls">
            <div className="fc-dots">
              {FEATURES.map((f, i) => (
                <button
                  key={f.title}
                  type="button"
                  className={"fc-dot" + (i === active ? " is-active" : "")}
                  aria-label={`Go to ${f.title}`}
                  aria-current={i === active}
                  onClick={() => goTo(i)}
                />
              ))}
            </div>
            <div className="fc-arrows">
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => goTo((active - 1 + n) % n)}>Previous</button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => goTo((active + 1) % n)}>Next</button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
