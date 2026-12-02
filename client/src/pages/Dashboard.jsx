// client/src/pages/Dashboard.jsx
// The home page of the app after login: a search box, a welcome line, an exam reminder and three cards.
// Design by Naz Saleh (frontend/src/App.jsx), moved into the main app: it uses the shared menu bar,
// works in light and dark mode, and the "Recent materials" card shows real data from the database.

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getMe } from '../api/auth.js'
import { listRecentMaterials } from '../api/courses.js'
import '../components/dashboard/Dashboard.css'

// SAMPLE DATA. Study groups and study partners are not built yet (there is no table for them),
// so these two cards show the sample entries from the original design. The cards say "Sample".
const SAMPLE_GROUPS = [
  { id: 1, name: 'CSE327 Study Group', role: 'Admin', members: '5 members' },
  { id: 2, name: 'Project Team', role: 'Member', members: '3 members' },
]

const SAMPLE_PARTNERS = [
  { id: 1, name: 'Student A', detail: 'Same course • 14 highlights' },
  { id: 2, name: 'Student B', detail: 'Same topic • 21 upvotes' },
]

// How many materials the card shows, and how many we load so the search has more to look at.
const SHOWN_MATERIALS = 5
const LOADED_MATERIALS = 20

// A short, readable file type from the MIME type saved in the database.
function typeLabel(mimeType) {
  if (mimeType === 'application/pdf') return 'PDF'
  if (mimeType.startsWith('image/')) return 'Image'
  if (mimeType.includes('word')) return 'Word'
  if (mimeType.includes('powerpoint') || mimeType.includes('presentation')) return 'PowerPoint'
  if (mimeType === 'text/plain') return 'Text'
  return 'File'
}

function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function Dashboard() {
  const [user, setUser] = useState(null)
  const [materials, setMaterials] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [connectedIds, setConnectedIds] = useState([])
  const [query, setQuery] = useState('')

  useEffect(() => {
    let cancelled = false // ignore the answers if the page is closed before they arrive

    async function load() {
      // Two independent requests. If the name cannot be loaded, the materials still show.
      const [me, recent] = await Promise.allSettled([getMe(), listRecentMaterials(LOADED_MATERIALS)])
      if (cancelled) return

      if (me.status === 'fulfilled') setUser(me.value.user)
      if (recent.status === 'fulfilled') setMaterials(recent.value)
      else setError(recent.reason.message)
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  function toggleConnect(id) {
    setConnectedIds((previous) =>
      previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
    )
  }

  // The search box filters the three cards (only the items that are on this page).
  const needle = query.trim().toLowerCase()
  const matches = (...texts) => !needle || texts.some((text) => text.toLowerCase().includes(needle))

  const groups = SAMPLE_GROUPS.filter((group) => matches(group.name, group.role, group.members))
  const partners = SAMPLE_PARTNERS.filter((partner) => matches(partner.name, partner.detail))
  const shownMaterials = materials
    .filter((material) => matches(material.title, material.course_code, typeLabel(material.mime_type)))
    .slice(0, SHOWN_MATERIALS)

  const firstName = user && user.name ? user.name.split(' ')[0] : ''

  return (
    <div className="dash-home">
      <div className="dash-home__search">
        <label className="dash-home__sr-only" htmlFor="dash-search">
          Search courses, materials, people
        </label>
        <input
          id="dash-search"
          type="search"
          value={query}
          placeholder="Search courses, materials, people"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <h1 className="dash-home__title">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</h1>
      <p className="dash-home__subtitle">Here is your study space today</p>

      {/* The exam text is sample text too: there is no exam date in the database yet. */}
      <section className="dash-home__banner" aria-label="Exam reminder">
        <div>
          <h2 className="dash-home__banner-title">Exam coming up: CSE327</h2>
          <p className="dash-home__banner-text">
            Get ranked topics, practice questions and a revision plan from your materials.
          </p>
        </div>
        {/* Disabled until Exam Mode is connected to the app. Then this becomes a <Link to="/exam">. */}
        <button
          type="button"
          className="dash-home__banner-button"
          disabled
          title="Exam Mode is not connected to the app yet"
        >
          Open Exam Mode
        </button>
      </section>

      <div className="dash-home__grid">
        <section className="dash-home__card" aria-labelledby="dash-groups">
          <h2 id="dash-groups" className="dash-home__card-title">
            My groups <span className="dash-home__tag">Sample</span>
          </h2>
          {groups.length === 0 ? (
            <p className="dash-home__note">No matches.</p>
          ) : (
            <ul className="dash-home__list">
              {groups.map((group) => (
                <li key={group.id} className="dash-home__row">
                  <div className="dash-home__row-text">
                    <div className="dash-home__row-title">{group.name}</div>
                    <div className="dash-home__row-detail">
                      {group.role} • {group.members}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dash-home__card" aria-labelledby="dash-materials">
          <h2 id="dash-materials" className="dash-home__card-title">
            Recent materials
          </h2>
          {loading ? (
            <p className="dash-home__note" role="status">
              Loading...
            </p>
          ) : error ? (
            <p className="dash-home__error" role="alert">
              {error}
            </p>
          ) : materials.length === 0 ? (
            <p className="dash-home__note">
              Nothing uploaded yet. Add a course and upload your notes in <Link to="/notes">Notes</Link>.
            </p>
          ) : shownMaterials.length === 0 ? (
            <p className="dash-home__note">No matches.</p>
          ) : (
            <ul className="dash-home__list">
              {shownMaterials.map((material) => (
                <li key={material.id} className="dash-home__row">
                  <div className="dash-home__row-text">
                    <div className="dash-home__row-title">{material.title}</div>
                    <div className="dash-home__row-detail">
                      {material.course_code} • {typeLabel(material.mime_type)} • {formatDate(material.created_at)}
                    </div>
                  </div>
                  {/* The server sends the file itself, so the browser shows it in a new tab. */}
                  <a
                    className="dash-home__button"
                    href={`/api/materials/${material.id}/file`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${material.title}`}
                  >
                    Open
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dash-home__card" aria-labelledby="dash-partners">
          <h2 id="dash-partners" className="dash-home__card-title">
            Suggested study partners <span className="dash-home__tag">Sample</span>
          </h2>
          {partners.length === 0 ? (
            <p className="dash-home__note">No matches.</p>
          ) : (
            <ul className="dash-home__list">
              {partners.map((partner) => {
                const connected = connectedIds.includes(partner.id)
                return (
                  <li key={partner.id} className="dash-home__row">
                    <div className="dash-home__row-text">
                      <div className="dash-home__row-title">{partner.name}</div>
                      <div className="dash-home__row-detail">{partner.detail}</div>
                    </div>
                    <button
                      type="button"
                      className="dash-home__button"
                      aria-pressed={connected}
                      onClick={() => toggleConnect(partner.id)}
                    >
                      {connected ? 'Connected' : 'Connect'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
