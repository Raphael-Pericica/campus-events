import { useEffect, useState } from 'react'
import { getMe, logout } from './api'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import VerifyPage from './pages/VerifyPage'
import CalendarPage from './pages/CalendarPage'
import MyEventsPage from './pages/MyEventsPage'
import NotificationsPage from './pages/NotificationsPage'
//SocietiesPage doesnt have a default export so it needs the curly brackets
import { SocietiesPage } from './pages/SocietiesPage'
import ProfilePage from './pages/ProfilePage'
import EventDetailPage from './pages/EventDetailPage'
import ManageEventPage from './pages/ManageEventPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import './App.css'

//for now the app is just log in -> see who youre logged in as -> log out
//when the frontend team adds more pages this is where routing would go
export default function App() {
  //undefined = still checking with the backend, null = not logged in, object = logged in
  const [user, setUser] = useState(undefined)
  const [error, setError] = useState('')
 //which screen to show: 'home', 'login', 'forgot' (forgot password) or 'profile'
  const [screen, setScreen] = useState('home')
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
    await logout().catch(() => {}) //even if the request fails, show the login page again
    setUser(null)
    setScreen('home')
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
if (screen === 'home') {
  return (
    <>
      {error && <p className="app-banner">{error}</p>}
        <HomePage
        user={user}
          onProfileClick={() => {
            if (user) {
              setScreen('profile')
            } else {
              setScreen('login')
            }
          }}
        />
    </>
  )
}
  if (!user && screen === 'forgot') {
    return (
      <ForgotPasswordPage
        onBack={() => setScreen('login')}
        onPasswordReset={(email) => {
          setLoginEmail(email)
          setNotice('Password updated. Log in with your new password.')
          setScreen('login')
        }}
      />
    )
  }

  if (!user) {
    return (
      <>
        {error && <p className="app-banner">{error}</p>}
        {/* key React starts a fresh login form when the filled in email changes */}
        <LoginPage
          key={loginEmail}
          initialEmail={loginEmail}
          notice={notice}
          onForgotPassword={() => {
            setNotice('')
            setScreen('forgot')
          }}
          onLoggedIn={(loggedInUser) => {
            setError('')
            setNotice('')
            setUser(loggedInUser)
            setScreen('home')
          }}
        />
      </>
    )
  }
  if (screen === 'profile') {
    return (
      <ProfilePage
        user={user}
        onUserChange={setUser}
        onLogout={handleLogout}
      />
    )
  }
  if (screen === 'calendar') return <CalendarPage user={user} />
  if (screen === 'my-events') return <MyEventsPage user={user} />
  if (screen === 'notifications') return <NotificationsPage user={user} />
  if (screen === 'societies') return <SocietiesPage user={user} />
  if (screen.startsWith('events/')) {
    const id = screen.split('/')[1]
    return <EventDetailPage id={id} user={user} />
  }
  if (screen.startsWith('manage/')) {
    const id = screen.split('/')[1]
    return <ManageEventPage id={id} user={user} />
  }
  
  //placeholder "home" until the real pages exist
  return (
    <main className="app-home">
      <h1>You're logged in</h1>
      <p>
        Signed in as <strong>{user.email}</strong>
      </p>
      
      {/* using app-logout since same look as the other button */}
      <button type="button" className="app-logout" onClick={() => setScreen('home')}>
        Back to home
      </button>

      <button type="button" className="app-logout" onClick={handleLogout}>
        Log out
      </button>
    </main>
  )
}
