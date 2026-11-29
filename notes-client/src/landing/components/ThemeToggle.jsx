import { useEffect, useState } from "react";

const read = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/* One theme for the whole site. The source of truth is <html data-theme> plus
   localStorage("theme"), so the landing, login and registration pages always agree. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(read);

  useEffect(() => {
    // follow any change to the attribute (including from another component)
    const mo = new MutationObserver(() => setTheme(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // follow a change made in another browser tab
    const onStorage = (e) => {
      if (e.key === "theme" && (e.newValue === "dark" || e.newValue === "light")) {
        document.documentElement.dataset.theme = e.newValue;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => { mo.disconnect(); window.removeEventListener("storage", onStorage); };
  }, []);

  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* storage unavailable */ }
  };

  return (
    <button type="button" className="btn btn-quiet btn-sm" onClick={flip} aria-pressed={theme === "dark"}>
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
