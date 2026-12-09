import { useState } from 'react'
import { applyToOrganise, getMyApplications, updateProfile } from '../api'
import Link from '../components/Link'
import { relative } from '../utils/format'
import { useLoad } from '../utils/useLoad'
import './ProfilePage.css'

// maps raw backend role names to nice labels for the badge
const ROLE_TEXT = {
  student: 'MU Student',
  organiser: 'Society Organiser',
  admin: 'MU Admin',
}

// pop-up form for students to ask admins to become a society organiser
function ApplyForm({ onSent }) {
  const [form, setForm] = useState({ societyName: '', role: '', reason: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // shortcut so we don't write 3 separate onChange handlers
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  // sends the form to the backend when they hit submit
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await applyToOrganise(form)
      onSent()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mu-apply-form">
      <label className="form-field">
        <span>MU Club, Society or Organisation</span>
        <input
          value={form.societyName}
          onChange={set('societyName')}
          placeholder="e.g. MU Computer Science Society"
          maxLength={100}
        />
      </label>
      <label className="form-field">
        <span>Committee Role</span>
        <input
          value={form.role}
          onChange={set('role')}
          placeholder="e.g. Events Officer / PRO"
          maxLength={100}
        />
      </label>
      <label className="form-field">
        <span>Additional details for MU Clubs & Socs (optional)</span>
        <textarea
          value={form.reason}
          onChange={set('reason')}
          placeholder="Briefly confirm your committee position..."
          maxLength={1000}
        />
      </label>
      {error && <p className="msg msg-error">{error}</p>}
      <button className="btn mu-btn-primary" disabled={busy || !form.societyName.trim() || !form.role.trim()}>
        {busy ? 'Submitting…' : 'Submit Organiser Application'}
      </button>
    </form>
  )
}

export default function ProfilePage({ user, onUserChange, onLogout }) {
  const apps = useLoad(() => getMyApplications(), [user.email])
  const [name, setName] = useState(user.name || '')
  const [saved, setSaved] = useState('')
  const [applying, setApplying] = useState(false)

  const pending = apps.data?.find((a) => a.status === 'pending')
  const latest = apps.data?.[0]

  const initials = (user.name || user.email || 'MU')
    .split(/[\s@._-]+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  async function saveName(e) {
    e.preventDefault()
    try {
      const res = await updateProfile(name)
      onUserChange({ ...user, name: res.user.name })
      setSaved('Saved')
    } catch (err) {
      setSaved(err.message)
    }
  }

  return (
    <div className="homepage-container mu-profile-page">
      {/* Maynooth Teal Top Banner */}
      <header className="wireframe-header mu-profile-header">
        <div>
          <span className="mu-campus-tag">MAYNOOTH UNIVERSITY · STUDENT PORTAL</span>
          <h2>My Profile</h2>
        </div>
        <span className="mu-role-badge">{ROLE_TEXT[user.role]}</span>
      </header>

      <main className="mu-profile-content">
        {/* Student ID Card */}
        <div className="card mu-id-card">
          <div className="mu-id-top">
            <div className="mu-avatar">{initials}</div>
            <div className="mu-id-info">
              <h3>{user.name || 'Maynooth Student'}</h3>
              <p className="mu-email">{user.email}</p>
              {user.societyName && (
                <p className="mu-soc-tag">
                  Organiser · <strong>{user.societyName}</strong>
                </p>
              )}
            </div>
          </div>

          <form onSubmit={saveName} className="inline-form mu-name-form">
            <label className="form-field" style={{ flex: 1, margin: 0 }}>
              <span>Display Name</span>
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setSaved('')
                }}
                placeholder="Shown to society organisers on attendee lists"
                maxLength={80}
              />
            </label>
            <button className="btn mu-btn-outline" style={{ alignSelf: 'flex-end' }}>
              Save
            </button>
          </form>
          {saved && <p className="mu-saved-msg">{saved}</p>}
        </div>

        {/* Quick Links with Minimalist Monochrome Icons */}
        <div className="card mu-card">
          <h3>Campus Shortcuts</h3>
          <div className="mu-links-grid">
            <Link className="mu-shortcut-tile" to="/my-events">
              <span className="mu-tile-icon">✦</span>
              <span>My Events</span>
            </Link>
            <Link className="mu-shortcut-tile" to="/notifications">
              <span className="mu-tile-icon">◈</span>
              <span>Notifications</span>
            </Link>
            <Link className="mu-shortcut-tile" to="/societies">
              <span className="mu-tile-icon">⊞</span>
              <span>Societies</span>
            </Link>
            {(user.role === 'organiser' || user.role === 'admin') && (
              <Link className="mu-shortcut-tile mu-tile-accent" to="/organiser">
                <span className="mu-tile-icon">⚙</span>
                <span>Organiser Hub</span>
              </Link>
            )}
            {user.role === 'admin' && (
              <Link className="mu-shortcut-tile mu-tile-accent" to="/admin">
                <span className="mu-tile-icon">❖</span>
                <span>Admin Panel</span>
              </Link>
            )}
          </div>
        </div>

        {/* Organiser Application Card */}
        {user.role === 'student' && (
          <div className="card mu-card mu-organiser-card">
            <h3>MU Clubs & Societies Organiser</h3>
            {pending ? (
              <p className="msg msg-info">
                Your application for <strong>{pending.societyName}</strong> was submitted {relative(pending.createdAt)} and
                is currently under review by MU Life admins.
              </p>
            ) : (
              <>
                {latest?.status === 'rejected' && (
                  <p className="msg msg-warn">
                    Your application for {latest.societyName} wasn't approved.
                    {latest.reviewNote && ` Note: ${latest.reviewNote}`}
                  </p>
                )}
                <p className="page-sub">
                  On a Maynooth society or club committee? Apply for organiser access to publish campus events and manage
                  student sign-ups.
                </p>
                {applying ? (
                  <ApplyForm
                    onSent={() => {
                      setApplying(false)
                      apps.reload()
                    }}
                  />
                ) : (
                  <button className="btn mu-btn-outline" onClick={() => setApplying(true)}>
                    Apply for Organiser Access
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <button className="btn btn-danger btn-block mu-logout-btn" onClick={onLogout}>
          Log out of MU Account
        </button>
      </main>

      {/* Consistent Bottom Navbar */}
      <nav className="bottom-navbar">
        <Link className="nav-item" to="/">
          <span className="nav-icon">⌂</span>
          <span className="nav-label">Home</span>
        </Link>
        <Link className="nav-item" to="/my-events">
          <span className="nav-icon">✦</span>
          <span className="nav-label">Events</span>
        </Link>
        <Link className="nav-item" to="/calendar">
          <span className="nav-icon">⊞</span>
          <span className="nav-label">Calendar</span>
        </Link>
        <Link className="nav-item active" to="/profile">
          <span className="nav-icon">☺</span>
          <span className="nav-label">Profile</span>
        </Link>
      </nav>
    </div>
  )
}