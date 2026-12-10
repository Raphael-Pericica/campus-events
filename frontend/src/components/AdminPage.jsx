//admin (story 17): approve or reject organiser applications, manage roles, see stats
import { useState } from 'react'
import { approveApplication, getAdminStats, getApplications, getUsers, rejectApplication, setUserRole } from '../api'
import { relative } from '../utils/format'
import { useLoad } from '../utils/useLoad'

function Applications({ onChange }) {
  const [status, setStatus] = useState('pending')
  const apps = useLoad(() => getApplications(status), [status])
  const [notes, setNotes] = useState({})
  const [error, setError] = useState('')

  async function decide(fn) {
    setError('')
    try {
      await fn()
      apps.reload()
      onChange()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="card">
      <h3>Organiser applications</h3>
      <div className="filter-section">
        {['pending', 'approved', 'rejected'].map((s) => (
          <button key={s} type="button" className={`filter-btn ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      {error && <p className="msg msg-error">{error}</p>}
      {apps.data?.length === 0 && <p className="empty">No {status} applications.</p>}
      {apps.data?.map((a) => (
        <div key={a.id} className="application">
          <div className="ticket-head">
            <strong>{a.societyName}</strong>
            <small style={{ color: '#64748b' }}>{relative(a.createdAt)}</small>
          </div>
          <p style={{ margin: '4px 0' }}>
            {a.email} · {a.role}
          </p>
          {a.reason && <p className="page-sub" style={{ margin: '4px 0 8px' }}>“{a.reason}”</p>}
          {a.status === 'pending' ? (
            <>
              <label className="form-field" style={{ marginBottom: 8 }}>
                <span className="sr-only">Note if rejecting</span>
                <input
                  placeholder="Note if rejecting (optional)"
                  value={notes[a.id] || ''}
                  onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                />
              </label>
              <div className="btn-row">
                <button className="btn btn-small" onClick={() => decide(() => approveApplication(a.id))}>
                  ✓ Approve
                </button>
                <button className="btn btn-danger btn-small" onClick={() => decide(() => rejectApplication(a.id, notes[a.id]))}>
                  ✗ Reject
                </button>
              </div>
            </>
          ) : (
            <p className="page-sub" style={{ margin: 0 }}>
              {a.status} by {a.reviewedBy} {relative(a.reviewedAt)}
              {a.reviewNote && ` · “${a.reviewNote}”`}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

function Users({ me, refreshKey }) {
  const users = useLoad(() => getUsers(), [refreshKey])
  const [q, setQ] = useState('')
  const [error, setError] = useState('')

  async function change(email, role) {
    setError('')
    try {
      await setUserRole(email, role)
      users.reload()
    } catch (err) {
      setError(err.message)
    }
  }

  const list = (users.data || []).filter((u) => u.email.includes(q.trim().toLowerCase()))

  return (
    <div className="card">
      <h3>Accounts ({users.data?.length ?? 0})</h3>
      <label className="form-field">
        <span className="sr-only">Search accounts</span>
        <input type="search" placeholder="Search by email…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error && <p className="msg msg-error">{error}</p>}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Account</th>
              <th>Verified</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.email}>
                <td>
                  <strong>{u.name || u.email.split('@')[0]}</strong>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{u.email}</div>
                </td>
                <td>{u.verified ? '✓' : '—'}</td>
                <td>
                  <select
                    value={u.role}
                    disabled={u.email === me.email}
                    onChange={(e) => change(u.email, e.target.value)}
                    aria-label={`Role for ${u.email}`}
                  >
                    <option value="student">Student</option>
                    <option value="organiser">Organiser</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function AdminPage({ user }) {
  const [refreshKey, setRefreshKey] = useState(0)
  const stats = useLoad(() => getAdminStats(), [refreshKey])
  const s = stats.data

  return (
    <div className="page">
      <h1>Admin</h1>
      <p className="page-sub">Only verified societies can post events.</p>

      {s && (
        <div className="stats">
          <div className="stat">
            <b>{s.users}</b>
            <span>accounts</span>
          </div>
          <div className="stat">
            <b>{s.organisers}</b>
            <span>organisers</span>
          </div>
          <div className="stat">
            <b>{s.societies}</b>
            <span>societies</span>
          </div>
          <div className="stat">
            <b>{s.upcomingEvents}</b>
            <span>upcoming events</span>
          </div>
          <div className="stat">
            <b>{s.registrations}</b>
            <span>sign-ups</span>
          </div>
          <div className="stat" style={s.pendingApplications ? { borderColor: '#f59e0b' } : undefined}>
            <b>{s.pendingApplications}</b>
            <span>pending applications</span>
          </div>
        </div>
      )}

      <Applications onChange={() => setRefreshKey((k) => k + 1)} />
      <Users me={user} refreshKey={refreshKey} />
    </div>
  )
}