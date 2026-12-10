//the frame around every page: header with the bell + login, and the bottom nav bar
//from Katie's home page wireframe, now shared by all the pages
import { useEffect, useState } from 'react'
import { getNotifications } from '../api'
import Icon from './Icon'
import Link from './Link'
import './Layout.css'

const NAV = [
  { to: '/', icon: 'home', label: 'Home' },
  { to: '/societies', icon: 'users', label: 'Societies' },
  { to: '/my-events', icon: 'ticket', label: 'My Events' },
  { to: '/calendar', icon: 'calendar', label: 'Calendar' },
  { to: '/profile', icon: 'user', label: 'Profile' },
]

//which bottom nav button to highlight for this path
function activeTab(path) {
  if (path === '/') return '/'
  const found = NAV.find((item) => item.to !== '/' && path.startsWith(item.to))
  return found ? found.to : null
}

export default function Layout({ user, path, children }) {
  const [unread, setUnread] = useState(0)

  //check for new notifications when the page changes and every 30 seconds
  useEffect(() => {
    if (!user) return
    let alive = true
    const check = () =>
      getNotifications()
        .then((res) => alive && setUnread(res.unread))
        .catch(() => {})
    check()
    const timer = setInterval(check, 30000)
    window.addEventListener('notifications-read', check)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('notifications-read', check)
    }
  }, [user, path])

  const tab = activeTab(path)

  return (
    <div className="layout">
      <header className="layout-header">
        <Link to="/" className="layout-brand">
          Campus Events
        </Link>
        <nav className="layout-links" aria-label="Main">
          {user && (user.role === 'organiser' || user.role === 'admin') && (
            <Link to="/organiser" className={path.startsWith('/organiser') ? 'current' : ''}>
              Organise
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link to="/admin" className={path.startsWith('/admin') ? 'current' : ''}>
              Admin
            </Link>
          )}
          {user ? (
            <Link to="/notifications" className="layout-bell" aria-label={`Notifications, ${unread} unread`}>
              <Icon name="bell" size={22} />
              {unread > 0 && <span className="layout-badge">{unread > 9 ? '9+' : unread}</span>}
            </Link>
          ) : (
            <Link to="/login" className="layout-login">
              Log in
            </Link>
          )}
        </nav>
      </header>

      <div className="layout-page">{children}</div>

      <nav className="bottom-navbar" aria-label="Sections">
        {NAV.map((item) => (
          <Link key={item.to} to={item.to} className={`nav-item ${tab === item.to ? 'active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">
              <Icon name={item.icon} size={22} />
            </span>
            <span className="nav-label">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}