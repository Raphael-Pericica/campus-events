//organiser view of one event: see who registered and message them (story 14),
//see the feedback (story 15), cancel the event
import { useCallback, useState } from 'react'
import {
  attendeesCsvLink,
  cancelEvent,
  getAttendees,
  getEvent,
  getFeedback,
  messageAttendees,
} from '../api'
import Stars from '../components/Stars'
import Icon from '../components/Icon'
import Link from '../components/Link'
import { dateTime, shortDate, timeRange } from '../utils/format'
import { useLoad } from '../utils/useLoad'

function AttendeesTab({ eventId, attendees }) {
  const [filter, setFilter] = useState('all')
  if (attendees.loading) return <p className="empty">Loading…</p>
  if (attendees.error) return <p className="msg msg-error">{attendees.error}</p>

  const { counts, attendees: list } = attendees.data
  const shown = list.filter((a) => (filter === 'all' ? true : filter === 'going' ? a.status === 'registered' : a.status === 'waitlisted'))

  return (
    <div className="card">
      <div className="ticket-head">
        <h3>People ({list.length})</h3>
        <a className="btn btn-outline btn-small" href={attendeesCsvLink(eventId)} download>
          <Icon name="download" size={16} /> Download CSV
        </a>
      </div>
      <p className="page-sub">
        {counts.registered} registered
        {counts.capacity != null && ` · capacity ${counts.capacity}`}
      </p>
      <div className="filter-section">
        {[
          ['all', 'Everyone'],
          ['going', 'Registered'],
          ['wait', 'Waitlist'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`filter-btn ${filter === value ? 'active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="empty">Nobody here.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Signed up</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.email}>
                  <td>
                    <strong>{a.name || a.email.split('@')[0]}</strong>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{a.email}</div>
                  </td>
                  <td>
                    <span className={`pill pill-${a.status === 'registered' ? 'good' : 'warn'}`}>{a.status}</span>
                  </td>
                  <td>{dateTime(a.registeredAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function MessageTab({ eventId, count }) {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      const res = await messageAttendees(eventId, subject, message)
      setResult({ type: 'ok', text: res.message })
      setSubject('')
      setMessage('')
    } catch (err) {
      setResult({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>Message everyone registered</h3>
      <p className="page-sub">Goes to {count} people by email and in their notifications.</p>
      <label className="form-field">
        <span>Subject</span>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} placeholder="Room change" />
      </label>
      <label className="form-field">
        <span>Message</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} />
      </label>
      {result && <p className={`msg msg-${result.type}`}>{result.text}</p>}
      <button className="btn" disabled={busy || !subject.trim() || !message.trim()}>
        {busy ? 'Sending…' : 'Send message'}
      </button>
    </form>
  )
}

function FeedbackTab({ eventId }) {
  const feedback = useLoad(() => getFeedback(eventId), [eventId])
  if (feedback.loading) return <p className="empty">Loading…</p>
  if (feedback.error) return <p className="msg msg-error">{feedback.error}</p>
  const f = feedback.data
  const max = Math.max(1, ...f.breakdown)

  return (
    <div className="card">
      <h3>Feedback</h3>
      {f.count === 0 ? (
        <p className="empty">No feedback yet. People who registered can rate the event once it starts.</p>
      ) : (
        <>
          <div className="feedback-summary">
            <div>
              <b>{f.averageRating}</b>
              <Stars value={f.averageRating} size={20} />
              <p>{f.count} reviews</p>
            </div>
            <div className="feedback-bars">
              {[5, 4, 3, 2, 1].map((stars) => (
                <div key={stars}>
                  <span>{stars}★</span>
                  <div className="progress">
                    <div style={{ width: `${(f.breakdown[stars - 1] / max) * 100}%`, background: '#f59e0b' }} />
                  </div>
                  <span>{f.breakdown[stars - 1]}</span>
                </div>
              ))}
            </div>
          </div>
          <h3 style={{ marginTop: 16 }}>Comments</h3>
          {f.comments.length === 0 && <p className="empty">No written comments.</p>}
          {f.comments.map((c, i) => (
            <blockquote key={i} className="comment">
              <Stars value={c.rating} size={14} />
              <p>{c.comment}</p>
            </blockquote>
          ))}
        </>
      )}
    </div>
  )
}

function CancelBox({ event, onCancelled }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  if (event.status === 'cancelled') return null

  async function submit(e) {
    e.preventDefault()
    try {
      await cancelEvent(event.id, reason)
      onCancelled()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="card">
      {!open ? (
        <button className="btn btn-danger" onClick={() => setOpen(true)}>
          Cancel this event
        </button>
      ) : (
        <form onSubmit={submit}>
          <h3>Cancel event?</h3>
          <p className="page-sub">
            Everyone registered ({event.registeredCount}) and on the waitlist ({event.waitlistCount}) will get an
            email. This can't be undone.
          </p>
          <label className="form-field">
            <span>Reason (optional, included in the email)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </label>
          {error && <p className="msg msg-error">{error}</p>}
          <div className="btn-row">
            <button className="btn btn-danger">Yes, cancel it</button>
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
              Keep it
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default function ManageEventPage({ id }) {
  const event = useLoad(() => getEvent(id), [id])
  const attendees = useLoad(() => getAttendees(id), [id])
  const [tab, setTab] = useState('people')
  const reloadAttendees = attendees.reload
  const reloadEvent = event.reload
  const refresh = useCallback(() => {
    reloadAttendees()
    reloadEvent()
  }, [reloadAttendees, reloadEvent])

  if (event.loading) return <p className="empty">Loading…</p>
  if (event.error) return <p className="msg msg-error page">{event.error}</p>
  const e = event.data
  if (!e.canManage) return <p className="msg msg-error page">Only the organiser of this event can see this page.</p>

  const counts = attendees.data?.counts

  return (
    <div className="page">
      <Link to={`/events/${e.id}`} className="back-link">
        ← Event page
      </Link>
      <h1>{e.title}</h1>
      <p className="page-sub">
        {shortDate(e.startsAt)}, {timeRange(e.startsAt, e.endsAt)} · {e.location}
        {e.status === 'cancelled' && <span className="pill pill-bad"> Cancelled</span>}
      </p>

      {counts && (
        <div className="stats">
          <div className="stat">
            <b>{counts.registered}</b>
            <span>registered{counts.capacity != null && ` of ${counts.capacity}`}</span>
          </div>
          <div className="stat">
            <b>{counts.waitlisted}</b>
            <span>on waitlist</span>
          </div>
          <div className="stat">
            <b>{e.averageRating ?? '–'}</b>
            <span>avg rating ({e.ratingCount})</span>
          </div>
        </div>
      )}

      <div className="tabs" role="tablist">
        {[
          ['people', 'Attendees'],
          ['message', 'Message'],
          ['feedback', 'Feedback'],
        ].map(([value, label]) => (
          <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'people' && <AttendeesTab eventId={e.id} attendees={attendees} />}
      {tab === 'message' && <MessageTab eventId={e.id} count={counts?.registered ?? 0} />}
      {tab === 'feedback' && <FeedbackTab eventId={e.id} />}
      <CancelBox event={e} onCancelled={refresh} />
    </div>
  )
}