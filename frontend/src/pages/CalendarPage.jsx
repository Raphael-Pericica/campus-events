// monthly campus event calendar — click any day to see what's on
import { useState } from 'react'
import { getEvents } from '../api'
import EventCard from '../components/EventCard'
import { dayKey, longDate } from '../utils/format'
import { useLoad } from '../utils/useLoad'
import './CalendarPage.css'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// turns year, month, day into "YYYY-MM-DD" so we can match events easily
function toDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export default function CalendarPage({ user }) {
  // every event from the backend, past ones too so you can look back at other months
  const { data, error, loading } = useLoad(() => getEvents({ when: 'all' }), [user?.email])
  const events = data || []
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedDate, setSelectedDate] = useState(
    toDateKey(today.getFullYear(), today.getMonth(), today.getDate())
  )
  const [onlyMine, setOnlyMine] = useState(false)

  // filter events if the student toggles "My Events"
  const visibleEvents = onlyMine ? events.filter((e) => e.myRegistration) : events

  // figure out how many days are in the month + which weekday the 1st lands on (Mon = 0)
  const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const monthLabel = new Date(viewYear, viewMonth).toLocaleString('en-IE', {
    month: 'long',
    year: 'numeric',
  })

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  // events happening on the day the user clicked
  const dayEvents = visibleEvents.filter((e) => dayKey(e.startsAt) === selectedDate)

  return (
    <div className="homepage-container mu-cal-page">
      {/* Maynooth teal header */}
      <header className="wireframe-header mu-cal-header">
        <div>
          <span className="mu-campus-tag">MAYNOOTH UNIVERSITY · CAMPUS SCHEDULE</span>
          <h2>Event Calendar</h2>
        </div>
        <button
          type="button"
          className={`mu-mine-toggle ${onlyMine ? 'active' : ''}`}
          onClick={() => setOnlyMine((v) => !v)}
        >
          {onlyMine ? 'My Events' : 'All Events'}
        </button>
      </header>

      <main className="mu-cal-content">
        {/* Month switcher + calendar grid */}
        <div className="card mu-cal-card">
          <div className="mu-cal-nav">
            <button type="button" className="mu-month-btn" onClick={prevMonth} aria-label="Previous month">
              ←
            </button>
            <h3>{monthLabel}</h3>
            <button type="button" className="mu-month-btn" onClick={nextMonth} aria-label="Next month">
              →
            </button>
          </div>

          <div className="mu-cal-weekdays">
            {DAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div className="mu-cal-grid">
            {/* blank cells before the 1st of the month */}
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="mu-cal-cell empty" />
            ))}

            {/* actual day buttons */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1
              const key = toDateKey(viewYear, viewMonth, day)
              const hasEvents = visibleEvents.some((e) => dayKey(e.startsAt) === key)
              const isSelected = selectedDate === key
              const isToday = key === dayKey(today)

              return (
                <button
                  key={key}
                  type="button"
                  className={`mu-cal-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                  aria-label={`${longDate(`${key}T12:00:00`)}${hasEvents ? ', has events' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDate(key)}
                >
                  <span>{day}</span>
                  {hasEvents && <span className="mu-event-dot" />}
                </button>
              )
            })}
          </div>
        </div>

        {/* List of events on the selected day */}
        <div className="mu-day-agenda">
          <h3 className="section-title">{longDate(`${selectedDate}T12:00:00`)}</h3>

          {loading && <p className="empty">Loading…</p>}
          {error && <p className="msg msg-error">{error}</p>}
          {data && dayEvents.length === 0 && (
            <div className="card">
              <p className="empty">No events scheduled for this date.</p>
            </div>
          )}
          <div className="events-list">
            {dayEvents.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}