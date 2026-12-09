//everything we told you about: reminders, changes, cancellations, waitlist spots
import { useEffect } from 'react'
import { getNotifications, markNotificationsRead } from '../api'
import Link from '../components/Link'
import { relative } from '../utils/format'
import { useLoad } from '../utils/useLoad'

export default function NotificationsPage({ user }) {
  const { data, error, loading } = useLoad(() => getNotifications(), [user.email])

  //opening the page marks them as read (the list still shows which ones were new)
  useEffect(() => {
    if (data?.unread) {
      markNotificationsRead()
        .then(() => window.dispatchEvent(new Event('notifications-read'))) //tells the bell to update
        .catch(() => {})
    }
  }, [data])

  return (
    <div className="page">
      <h1>Notifications</h1>
      <p className="page-sub">These are also sent to {user.email}.</p>
      {loading && <p className="empty">Loading…</p>}
      {error && <p className="msg msg-error">{error}</p>}
      {data?.notifications.length === 0 && <p className="empty">Nothing yet.</p>}
      {data?.notifications.map((n) => (
        <div key={n.id} className="card notification" style={!n.read ? { borderLeft: '4px solid #006778' } : undefined}>
          <div className="ticket-head">
            <strong>{n.title}</strong>
            <small style={{ color: '#64748b', whiteSpace: 'nowrap' }}>{relative(n.createdAt)}</small>
          </div>
          <p style={{ margin: '6px 0 0', whiteSpace: 'pre-line', color: '#334155' }}>{n.body}</p>
          {n.eventId && (
            <Link to={`/events/${n.eventId}`} style={{ display: 'inline-block', marginTop: 6, fontWeight: 600 }}>
              View event →
            </Link>
          )}
        </div>
        ))}
        </div>
      )
    }