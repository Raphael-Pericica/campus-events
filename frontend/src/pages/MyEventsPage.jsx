//"My Events" (story 7): everything Im registered or waitlisted for, plus past events
//so I can leave feedback
import { useState } from 'react'
import { getMyEvents } from '../api'
import EventCard from '../components/EventCard'
import Icon from '../components/Icon'
import Link from '../components/Link'
import { useLoad } from '../utils/useLoad'

export default function MyEventsPage({ user }) {
  const { data, error, loading } = useLoad(() => getMyEvents(), [user.email])
  const [tab, setTab] = useState('upcoming')

  const upcoming = (data || []).filter((e) => !e.isPast)
  const past = (data || []).filter((e) => e.isPast).reverse()
  //past events that still need a rating
  const toRate = past.filter((e) => e.status !== 'cancelled' && e.myRegistration?.status === 'registered' && !e.myFeedback)
  const list = tab === 'upcoming' ? upcoming : past

  return (
    <div className="page">
      <h1>My Events</h1>
      <p className="page-sub">Your sign-ups. Tap an event to see the details.</p>

      {toRate.length > 0 && (
        <p className="msg msg-info">
          <Icon name="star" size={16} /> You have {toRate.length} past {toRate.length === 1 ? 'event' : 'events'} to rate.{' '}
          <Link to={`/events/${toRate[0].id}`}>Rate {toRate[0].title}</Link>
        </p>
      )}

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
      {data && list.length === 0 && (
        <div className="empty">
          <p>{tab === 'upcoming' ? "You haven't signed up for anything yet." : 'No past events.'}</p>
          {tab === 'upcoming' && (
            <Link className="btn" to="/">
              Browse events
            </Link>
          )}
        </div>
      )}
      <div className="events-list">
        {list.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            extra={
              event.isPast && event.myFeedback ? (
                <p className="rating-mini" style={{ marginTop: 8 }}>
                  You rated it {event.myFeedback.rating}★
                </p>
              ) : null
            }
          />
        ))}
      </div>
    </div>
  )
}