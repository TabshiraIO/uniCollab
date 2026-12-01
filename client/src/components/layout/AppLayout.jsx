import { Link, NavLink, Outlet } from 'react-router-dom'
import './AppLayout.css'
import ThemeToggle from './ThemeToggle'

const NAV_LINKS = [
    {to: '/dashboard', label: "Dashboard"},
    {to: '/notes', label: "Notes"},
    {to: '/chat', label: "AI Chat"},
    {to: '/pdf', label: "PDF Workspace"},
]

export default function AppLayout() {
    return (
        <>
            <header className="app-nav">
                <Link to="/" className="app-nav__brand">
                  UniCollab
                </Link>
                <nav className="app-nav__links" aria-label="Main">
                    {NAV_LINKS.map((link) => (
                        <NavLink
                          key={link.to}
                          to={link.to}
                          className={({ isActive }) =>
                            isActive ? 'app-nav__link is-active' : 'app-nav__link'
                          }
                        >
                         {link.label}
                         </NavLink>
                      ))}
                    </nav>
                    <ThemeToggle />
            </header>
            <div className="app-content">
                <Outlet />
            </div>
        </>
    )
}