import { useEffect, useRef } from "react";

/* Hanging strands with glowing ends. The mouse pushes them away and they swing back. */
export default function HangingLights({ minLen = 40, spread = 0.6, trackWindow = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas.parentElement;
    const ctx = canvas.getContext("2d");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = { x: -9999, y: -9999 };
    const colors = { line: "", dot: "" };
    const RADIUS = 110, FRICTION = 0.985, GRAVITY = 0.35;
    let w = 0, h = 0, strands = [], raf = 0, visible = true;

    const readColors = () => {
      // Read the colors from the container (inside .landing), because the landing colors are defined on
      // .landing and not on :root.
      const cs = getComputedStyle(host);
      colors.line = cs.getPropertyValue("--color-muted").trim();
      colors.dot = cs.getPropertyValue("--color-accent").trim();
    };

    const step = () => {
      for (const s of strands) {
        const vx = (s.x - s.ox) * FRICTION;
        const vy = (s.y - s.oy) * FRICTION + GRAVITY;
        s.ox = s.x; s.oy = s.y;
        s.x += vx; s.y += vy;

        const dx = s.x - mouse.x, dy = s.y - mouse.y;
        const dist = Math.hypot(dx, dy);
        if (dist < RADIUS && dist > 0.001) {
          const force = (RADIUS - dist) / RADIUS;
          s.x += (dx / dist) * force * 8;
          s.y += (dy / dist) * force * 8;
        }

        const ax = s.x - s.ax, ay = s.y;
        const d = Math.hypot(ax, ay) || 1;
        s.x = s.ax + (ax / d) * s.len;
        s.y = (ay / d) * s.len;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1;
      for (const s of strands) {
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = colors.line;
        ctx.beginPath(); ctx.moveTo(s.ax, 0); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.dot;
        ctx.shadowColor = colors.dot;
        ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }
    };

    const build = () => {
      const r = host.getBoundingClientRect();
      w = r.width; h = r.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(90, Math.floor(w / 16));
      strands = Array.from({ length: n }, (_, i) => {
        const ax = (i + Math.random() * 0.8) * (w / n);
        const len = minLen + Math.random() * h * spread;
        const x = ax + (Math.random() - 0.5) * 30;
        return { ax, len, x, y: len, ox: x, oy: len, r: 1.5 + Math.random() * 1.5 };
      });
      if (reduce) { for (let i = 0; i < 200; i++) step(); draw(); }
    };

    const loop = () => {
      if (visible) { step(); draw(); }
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
    };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };

    readColors();
    build();
    // trackWindow: follow the pointer anywhere on the page (used where the strings sit behind other content)
    const moveTarget = trackWindow ? window : host;
    const leaveTarget = trackWindow ? document.documentElement : host;
    moveTarget.addEventListener("pointermove", onMove);
    leaveTarget.addEventListener("pointerleave", onLeave);
    const ro = new ResizeObserver(build); ro.observe(host);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);
    const mo = new MutationObserver(() => { readColors(); if (reduce) draw(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    if (!reduce) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      moveTarget.removeEventListener("pointermove", onMove);
      leaveTarget.removeEventListener("pointerleave", onLeave);
      ro.disconnect(); io.disconnect(); mo.disconnect();
    };
  }, [minLen, spread, trackWindow]);

  return <canvas ref={ref} className="lights" aria-hidden="true" />;
}
