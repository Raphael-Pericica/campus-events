import { useEffect, useState } from 'react'
import { getMe, logout } from './api'
import Layout from './components/Layout'
import Link from './components/Link'
import { match, navigate, usePath } from './router'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import VerifyPage from './pages/VerifyPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import EventDetailPage from './pages/EventDetailPage'
import EventFormPage from './pages/EventFormPage'
import ManageEventPage from './pages/ManageEventPage'
import MyEventsPage from './pages/MyEventsPage'
import CalendarPage from './pages/CalendarPage'
import { SocietiesPage, SocietyPage } from './pages/SocietiesPage'
import ProfilePage from './pages/ProfilePage'
import OrganiserPage from './pages/OrganiserPage'
import AdminPage from './pages/AdminPage'
import NotificationsPage from './pages/NotificationsPage'
import './App.css'

//where to go after logging in, from /login?next=/events/3
function nextFrom(path) {
  const next = new URLSearchParams(path.split('?')[1] || '').get('next')
  return next && next.startsWith('/') ? next : '/'
}

//the pages besides home and login, gives null if theres no page for this screen
function findPage(screen, user, setUser, handleLogout) {
  let m
  //anyone can see these
  if (screen === '/societies') return <SocietiesPage user={user} />
  if ((m = match('/societies/:id', screen))) return <SocietyPage id={m.id} user={user} />

  //have to be logged in for the rest (App shows the login page if youre not)
  if (screen === '/profile') return <ProfilePage user={user} onUserChange={setUser} onLogout={handleLogout} />
  if (screen === '/my-events') return <MyEventsPage user={user} />
  if (screen === '/notifications') return <NotificationsPage user={user} />
  if (screen === '/calendar') return <CalendarPage user={user} />

  //only organisers and admins
  if (user?.role === 'organiser' || user?.role === 'admin') {
    if (screen === '/organiser') return <OrganiserPage user={user} />
    if (screen === '/events/new') return <EventFormPage user={user} />
    if ((m = match('/events/:id/edit', screen))) return <EventFormPage id={m.id} user={user} />
    if ((m = match('/events/:id/manage', screen))) return <ManageEventPage id={m.id} />
  }
  if (user?.role === 'admin' && screen === '/admin') return <AdminPage user={user} />

  //has to be after /events/new or "new" would be treated as an event id
  if (screen !== '/events/new' && (m = match('/events/:id', screen))) return <EventDetailPage id={m.id} user={user} />
  return null
}

//the app starts on the home page, and you log in to see the rest
export default function App() {
  //undefined = still checking with the backend, null = not logged in, object = logged in
  const [user, setUser] = useState(undefined)
  const [error, setError] = useState('')
  //which screen to show, from the url after the #: '/', '/login', '/forgot', '/profile', '/events/3'...
  //so the back button, refresh and links all work
  const path = usePath()
  const screen = path.split('?')[0]
  //after a password reset fill in their email on the login page and say it worked
  const [loginEmail, setLoginEmail] = useState('')
  const [notice, setNotice] = useState('')

  //when the page first loads, ask the backend if the session cookie is still valid,
  //so a refresh doesn't log you out
  useEffect(() => {
    getMe()
      .then(setUser)
      .catch((err) => {
        setError(err.message)
        setUser(null)
      })
  }, [])

  async function handleLogout() {
    await logout().catch(() => {}) //even if the request fails, show the home page again
    setUser(null)
    navigate('/')
  }

  if (user === undefined) {
    return <p className="app-loading">Loading…</p>
  }

  // logged in but email not verified yet
  if (user && !user.verified) {
    return (
      <VerifyPage
        email={user.email}
        onVerified={() => setUser({ ...user, verified: true })}
        onUseDifferentEmail={handleLogout}
      />
    )
  }

  // showing the HomePage first (MUST be above "if (!user)" so logged-out visitors see it)
  if (screen === '/') {
    return (
      <Layout user={user} path={screen}>
        {error && <p className="app-banner">{error}</p>}
        <HomePage
          user={user}
          onProfileClick={() => {
            if (user) {
              navigate('/profile')
            } else {
              navigate('/login')
            }
          }}
        />
      </Layout>
    )
  }

  if (!user && screen === '/forgot') {
    return (
      <ForgotPasswordPage
        onBack={() => navigate('/login')}
        onPasswordReset={(email) => {
          setLoginEmail(email)
          setNotice('Password updated. Log in with your new password.')
          navigate('/login')
        }}
      />
    )
  }

  //societies are the only other pages you can see without logging in
  const isPublic = screen.startsWith('/societies')

  if (!user && !isPublic) {
    return (
      <>
        {error && <p className="app-banner">{error}</p>}
        {/* key React starts a fresh login form when the filled in email changes */}
        <LoginPage
          key={loginEmail}
          initialEmail={loginEmail}
          notice={notice}
          onBack={() => navigate('/')}
          onForgotPassword={() => {
            setNotice('')
            navigate('/forgot')
          }}
          onLoggedIn={async (loggedInUser) => {
            setError('')
            setNotice('')
            //the login reply doesnt have the name / society, so load the full profile
            const full = await getMe().catch(() => null)
            setUser(full || loggedInUser)
            //if they were stopped on the way to a page (like /my-events) they just stay there
            if (screen === '/login') navigate(nextFrom(path))
          }}
        />
      </>
    )
  }

  //already logged in, so go home (or where they were headed) instead of the login page
  if (screen === '/login' || screen === '/forgot') {
    navigate(nextFrom(path))
    return null
  }

  return (
    <Layout user={user} path={screen}>
      {error && <p className="app-banner">{error}</p>}
      {/* key makes React start each page fresh when the url changes */}
      <div key={screen}>
        {findPage(screen, user, setUser, handleLogout) || (
          <div className="page empty">
            <h1>Page not available</h1>
            <p className="page-sub">It doesn't exist, or you don't have permission to see it.</p>
            <Link className="btn btn-outline" to="/">
              Back to home
            </Link>
          </div>
        )}
      </div>
    </Layout>
  )
}
