//organiser dashboard: my events with sign up numbers, and a button to make a new one
import { useState } from 'react'
import { getManagedEvents } from '../api'
import Link from '../components/Link'
import { shortDate, time } from '../utils/format'
import { useLoad } from '../utils/useLoad'

export default function OrganiserPage({ user }) {
  const { data, error, loading } = useLoad(() => getManagedEvents(), [user.email])
  const [tab, setTab] = useState('upcoming')

  const upcoming = (data || []).filter((e) => !e.isPast).reverse()
  const past = (data || []).filter((e) => e.isPast)
  const list = tab === 'upcoming' ? upcoming : past

  const totals = (data || []).reduce(
    (t, e) => ({
      registered: t.registered + e.registeredCount,
      ratings: t.ratings + e.ratingCount,
      ratingSum: t.ratingSum + (e.averageRating || 0) * e.ratingCount,
    }),
    { registered: 0, ratings: 0, ratingSum: 0 },
  )

  return (
    <div className="page">
      <div className="ticket-head">
        <div>
          <h1>Organiser</h1>
          <p className="page-sub" style={{ margin: 0 }}>
            {user.role === 'admin' ? 'All events (you are an admin)' : user.societyName || 'Your events'}
          </p>
        </div>
        <Link className="btn" to="/events/new">
          + New event
        </Link>
      </div>

      <div className="stats" style={{ marginTop: 16 }}>
        <div className="stat">
          <b>{upcoming.filter((e) => e.status === 'scheduled').length}</b>
          <span>upcoming events</span>
        </div>
        <div className="stat">
          <b>{totals.registered}</b>
          <span>total sign-ups</span>
        </div>
        <div className="stat">
          <b>{totals.ratings ? (totals.ratingSum / totals.ratings).toFixed(1) : '–'}</b>
          <span>avg rating</span>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'upcoming'} className={tab === 'upcoming' ? 'active' : ''} onClick={() => setTab('upcoming')}>
          Upcoming ({upcoming.length})
        </button>
        <button role="tab" aria-selected={tab === 'past'} className={tab === 'past' ? 'active' : ''} onClick={() => setTab('past')}>
          Past ({past.length})
        </button>
      </div>

      {loading && <p className="empty">Loading…</p>}
      {error && <p className="msg msg-error">{error}</p>}
      {data && list.length === 0 && <p className="empty">No events here yet.</p>}

      {list.map((e) => {
        const fill = e.capacity ? Math.round((e.registeredCount / e.capacity) * 100) : null
        return (
          <div key={e.id} className="card">
            <div className="ticket-head">
              <div>
                <Link to={`/events/${e.id}`}>
                  <strong>{e.title}</strong>
                </Link>
                <div className="page-sub" style={{ margin: 0, fontSize: '0.9rem' }}>
                  {shortDate(e.startsAt)} {time(e.startsAt)} · {e.location}
                </div>
              </div>
              {e.status === 'cancelled' && <span className="pill pill-bad">Cancelled</span>}
            </div>
            <div style={{ margin: '10px 0' }}>
              <div className="page-sub" style={{ margin: '0 0 4px', fontSize: '0.85rem' }}>
                {e.registeredCount}
                {e.capacity != null ? ` / ${e.capacity}` : ''} registered
                {e.waitlistCount > 0 && ` · ${e.waitlistCount} waitlisted`}
                {e.averageRating != null && ` · ★ ${e.averageRating}`}
              </div>
              {fill != null && (
                <div className="progress">
                  <div style={{ width: `${Math.min(100, fill)}%` }} />
                </div>
              )}
            </div>
            <div className="btn-row">
              <Link className="btn btn-small" to={`/events/${e.id}/manage`}>
                {e.isPast ? 'Attendees & feedback' : 'Attendees'}
              </Link>
              {e.status !== 'cancelled' && !e.isPast && (
                <Link className="btn btn-outline btn-small" to={`/events/${e.id}/edit`}>
                  Edit
                </Link>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}