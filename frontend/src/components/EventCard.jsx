//one event in a list (home page, My Events, society pages, organiser dashboard)
import Link from './Link'
import { availability } from '../utils/eventStatus'
import { CATEGORY_COLOURS, shortDate, timeRange } from '../utils/format'

export function CategoryBadge({ category }) {
  return (
    <span className="badge" style={{ background: CATEGORY_COLOURS[category] || '#006778' }}>
      {category}
    </span>
  )
}

export default function EventCard({ event, extra }) {
  const status = availability(event)
  const mine = event.myRegistration

  return (
    <Link to={`/events/${event.id}`} className={`event-card ${event.status === 'cancelled' ? 'is-cancelled' : ''}`}>
      <div className="event-card-top">
        <CategoryBadge category={event.category} />
        {mine && (
          <span className={`pill pill-${mine.status === 'registered' ? 'good' : 'warn'}`}>
            {mine.status === 'registered' ? '✓ Registered' : `Waitlist #${mine.waitlistPosition}`}
          </span>
        )}
      </div>
      <h4>{event.title}</h4>
      {event.host && <p className="organiser">by {event.host}</p>}
      <div className="event-details">
        <p>
          <strong>◷</strong> {shortDate(event.startsAt)}, {timeRange(event.startsAt, event.endsAt)}
        </p>
        <p>
          <strong>⚲ </strong> {event.location}
        </p>
      </div>
      <div className="event-card-bottom">
        <span className={`availability tone-${status.tone}`}>{status.text}</span>
        {event.averageRating != null && (
          <span className="rating-mini">
            ★ {event.averageRating} ({event.ratingCount})
          </span>
        )}
      </div>
      {extra}
    </Link>
  )
}