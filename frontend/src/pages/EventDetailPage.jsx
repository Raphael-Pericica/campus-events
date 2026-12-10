//full details for one event (story 4) and everything you can do with it:
//register / waitlist / cancel (story 5),
//feedback after the event (story 10), and the organiser buttons
import { useState } from 'react'
import {
  cancelRegistration,
  getEvent,
  registerForEvent,
  sendFeedback,
} from '../api'
import { CategoryBadge } from '../components/EventCard'
import { availability } from '../utils/eventStatus'
import Stars from '../components/Stars'
import Icon from '../components/Icon'
import Link from '../components/Link'
import { navigate } from '../router'
import { longDate, relative, timeRange, dateTime } from '../utils/format'
import { useLoad } from '../utils/useLoad'
import './EventDetailPage.css'

function FeedbackForm({ event, onSaved }) {
  const [rating, setRating] = useState(event.myFeedback?.rating || 0)
  const [comment, setComment] = useState(event.myFeedback?.comment || '')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setDone('')
    setSaving(true)
    try {
      const res = await sendFeedback(event.id, rating, comment)
      setDone(res.message)
      onSaved(res.event)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>{event.myFeedback ? 'Your feedback' : 'How was it?'}</h3>
      <p className="page-sub">Your rating helps the organisers plan better events. Comments are anonymous.</p>
      <Stars value={rating} onChange={setRating} size={34} />
      <label className="form-field" style={{ marginTop: 12 }}>
        <span>Comment (optional)</span>
        <textarea value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} />
      </label>
      {error && <p className="msg msg-error">{error}</p>}
      {done && <p className="msg msg-ok">{done}</p>}
      <button className="btn" disabled={!rating || saving}>
        {saving ? 'Sending…' : event.myFeedback ? 'Update feedback' : 'Send feedback'}
      </button>
    </form>
  )
}

export default function EventDetailPage({ id, user }) {
  const { data: event, error, loading, setData } = useLoad(() => getEvent(id), [id, user?.email])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null) //{ type: 'ok' | 'error', text }

  if (loading) return <p className="empty">Loading…</p>
  if (error) {
    return (
      <div className="page">
        <Link to="/" className="back-link">
          ← Back to events
        </Link>
        <p className="msg msg-error">{error}</p>
      </div>
    )
  }

  const mine = event.myRegistration
  const status = availability(event)
  const fill = event.capacity ? Math.min(100, Math.round((event.registeredCount / event.capacity) * 100)) : 0

  async function act(fn, successText) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fn()
      setData(res.event)
      setMessage({ type: 'ok', text: typeof successText === 'function' ? successText(res) : successText })
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  const register = () =>
    act(
      () => registerForEvent(event.id),
      (res) =>
        res.status === 'registered'
          ? "You're registered! You'll find it in My Events."
          : `The event is full, so you're on the waitlist (#${res.event.myRegistration.waitlistPosition}). We'll let you know if a spot opens up.`,
    )

  const cancel = () =>
    act(
      () => cancelRegistration(event.id),
      mine?.status === 'waitlisted' ? 'You left the waitlist.' : 'Your registration was cancelled.',
    )

  return (
    <div className="page event-page">
      <a href="#/" className="back-link" onClick={(e) => { e.preventDefault(); window.history.length > 1 ? window.history.back() : navigate('/') }}>
        ← Back
      </a>

      {event.imageUrl && <img className="event-hero" src={event.imageUrl} alt="" />}

      <div className="event-head">
        <CategoryBadge category={event.category} />
        <span className={`availability tone-${status.tone}`}>{status.text}</span>
      </div>
      <h1>{event.title}</h1>
      {event.society ? (
        <p className="page-sub">
          by <Link to={`/societies/${event.society.id}`}>{event.society.name}</Link>
          {event.host && event.host !== event.society.name && ` · with ${event.host}`}
        </p>
      ) : (
        event.host && <p className="page-sub">by {event.host}</p>
      )}

      {event.status === 'cancelled' && (
        <p className="msg msg-error">
          <strong>This event has been cancelled.</strong>
          {event.cancelReason && ` ${event.cancelReason}`}
        </p>
      )}

      <section className="card event-facts">
        <div>
          <span aria-hidden="true"><Icon name="calendar" /></span>
          <div>
            <strong>{longDate(event.startsAt)}</strong>
            <p>
              {timeRange(event.startsAt, event.endsAt)} · {relative(event.startsAt)}
            </p>
          </div>
        </div>
        <div>
          <span aria-hidden="true"><Icon name="pin" /></span>
          <div>
            <strong>{event.location}</strong>
            <p>Maynooth University</p>
          </div>
        </div>
        <div>
          <span aria-hidden="true"><Icon name="users" /></span>
          <div>
            <strong>
              {event.capacity == null
                ? `${event.registeredCount} going · no limit`
                : `${event.registeredCount} / ${event.capacity} registered`}
            </strong>
            {event.capacity != null && (
              <div className="progress" aria-hidden="true">
                <div style={{ width: `${fill}%` }} />
              </div>
            )}
            {event.waitlistCount > 0 && <p>{event.waitlistCount} on the waitlist</p>}
          </div>
        </div>
        {event.signupDeadline && (
          <div>
            <span aria-hidden="true"><Icon name="clock" /></span>
            <div>
              <strong>Sign up by {dateTime(event.signupDeadline)}</strong>
              <p>{new Date(event.signupDeadline) > new Date() ? relative(event.signupDeadline) : 'Sign-ups have closed'}</p>
            </div>
          </div>
        )}
        {event.averageRating != null && (
          <div>
            <span aria-hidden="true"><Icon name="star" /></span>
            <div>
              <Stars value={event.averageRating} size={18} />
              <p>
                {event.averageRating} from {event.ratingCount} {event.ratingCount === 1 ? 'review' : 'reviews'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ---------- register ---------- */}
      <section className="card">
        {message && <p className={`msg msg-${message.type}`}>{message.text}</p>}

        {!user && event.signupOpen && (
          <>
            <h3>Want to go?</h3>
            <p className="page-sub">Log in with your @mumail.ie account to register.</p>
            <button className="btn btn-block" onClick={() => navigate(`/login?next=/events/${event.id}`)}>
              Log in to register
            </button>
          </>
        )}

        {user && !mine && event.signupOpen && (
          <>
            <h3>{event.spotsLeft === 0 ? 'This event is full' : 'Going?'}</h3>
            <p className="page-sub">
              {event.spotsLeft === 0
                ? "Join the waitlist and you'll be moved in automatically if someone cancels."
                : "Register to save your spot. We'll remind you the day before."}
            </p>
            <button className="btn btn-block" onClick={register} disabled={busy}>
              {busy ? 'Please wait…' : event.spotsLeft === 0 ? 'Join waitlist' : 'Register'}
            </button>
          </>
        )}

        {mine?.status === 'waitlisted' && (
          <>
            <h3>You're on the waitlist</h3>
            <p className="page-sub">
              You're number <strong>{mine.waitlistPosition}</strong>. If someone cancels you'll be moved in and we'll
              let you know.
            </p>
            {!event.hasStarted && (
              <button className="btn btn-danger" onClick={cancel} disabled={busy}>
                Leave waitlist
              </button>
            )}
          </>
        )}

        {mine?.status === 'registered' && (
          <>
            <h3>{event.isPast ? 'You were registered' : "You're going!"}</h3>
            <div className="btn-row" style={{ marginTop: 12 }}>
              {!event.hasStarted && event.status !== 'cancelled' && (
                <button className="btn btn-danger" onClick={cancel} disabled={busy}>
                  Cancel registration
                </button>
              )}
            </div>
          </>
        )}

        {!mine && !event.signupOpen && event.status !== 'cancelled' && (
          <p className="empty">
            {event.isPast
              ? 'This event has finished.'
              : event.hasStarted
                ? 'This event has already started.'
                : 'Sign-ups for this event have closed.'}
          </p>
        )}
        {!mine && event.status === 'cancelled' && <p className="empty">Registration is closed.</p>}
      </section>

      {event.description && (
        <section className="card">
          <h3>About this event</h3>
          <p className="event-description">{event.description}</p>
        </section>
      )}

      {mine?.status === 'registered' && event.hasStarted && event.status !== 'cancelled' && (
        <FeedbackForm event={event} onSaved={setData} />
      )}

      {/* ---------- organiser ---------- */}
      {event.canManage && (
        <section className="card manage-box">
          <h3>Organiser tools</h3>
          <p className="page-sub">
            {event.registeredCount} registered · {event.waitlistCount} waitlisted
          </p>
          <div className="btn-row">
            <Link className="btn" to={`/events/${event.id}/manage`}>
              Attendees &amp; feedback
            </Link>
            {event.status !== 'cancelled' && (
              <Link className="btn btn-outline" to={`/events/${event.id}/edit`}>
                Edit event
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
