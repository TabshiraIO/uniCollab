import { useEffect, useState } from 'react'
import './ThemeToggle.css'

// The theme lives on <html data-theme="dark">. theme.css reads that attribute.
// The small script in index.html sets it before React loads, so the page does not flash.
function readTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme)

  // Sync the state to the page and to localStorage whenever it changes.
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // Private mode can block storage. The toggle still works for this visit.
    }
  }, [theme])

  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      className="theme-toggle"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {/* Day scene: sun and warm hills. Pure decoration, so it is hidden from screen readers. */}
      <span className="theme-toggle__scene theme-toggle__scene--day" aria-hidden="true">
        <svg viewBox="0 0 76 36" preserveAspectRatio="xMidYMid slice">
          <circle className="sun-halo" cx="15" cy="12" r="9" />
          <circle className="sun" cx="15" cy="12" r="4.5" />
          <path className="hill hill--back" d="M0 26 C10 18 20 20 30 24 C42 29 52 18 76 22 V36 H0 Z" />
          <path className="hill hill--front" d="M0 31 C12 25 24 28 36 30 C48 32 62 26 76 29 V36 H0 Z" />
        </svg>
      </span>

      {/* Night scene: stars, crescent moon and dark hills. */}
      <span className="theme-toggle__scene theme-toggle__scene--night" aria-hidden="true">
        <svg viewBox="0 0 76 36" preserveAspectRatio="xMidYMid slice">
          <circle className="star" cx="12" cy="9" r="1" />
          <circle className="star" cx="24" cy="15" r="0.8" />
          <circle className="star" cx="34" cy="7" r="1.1" />
          <circle className="star" cx="45" cy="13" r="0.7" />
          <circle className="star" cx="52" cy="5" r="0.9" />
          <path
            className="moon"
            transform="translate(55 4) scale(0.7)"
            d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"
          />
          <path className="hill hill--back" d="M0 26 C10 18 20 20 30 24 C42 29 52 18 76 22 V36 H0 Z" />
          <path className="hill hill--front" d="M0 31 C12 25 24 28 36 30 C48 32 62 26 76 29 V36 H0 Z" />
        </svg>
      </span>

      <span className="theme-toggle__thumb" />
    </button>
  )
}
