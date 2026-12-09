// monthly campus event calendar — click any day to see what's on
import { useState } from 'react'
import Link from '../components/Link'
//CalendarPage.css was never pushed so this import broke the build, add it back once the css is in the repo
//import './CalendarPage.css'

// temp mock events so you can test the calendar layout before hooking up api.js
const MOCK_CALENDAR_EVENTS = [
  {
    id: 1,
    title: 'CS Society Tech Talk',
    date: '2026-12-03',
    time: '6:00 PM',
    location: 'Eolas Building, Lab 1',
    organizer: 'MU Computer Science Society',
    category: 'Academic',
    registered: true,
  },
  {
    id: 2,
    title: 'GAA Winter Training',
    date: '2026-12-05',
    time: '11:00 AM',
    location: 'North Campus Pitch',
    organizer: 'Maynooth GAA',
    category: 'Sports',
    registered: false,
  },
  {
    id: 3,
    title: 'IBM Career Workshop',
    date: '2026-12-10',
    time: '10:00 AM',
    location: 'Callan Hall',
    organizer: 'IBM',
    category: 'Workshops',
    registered: true,
  },
  {
    id: 4,
    title: 'Christmas Quiz Night',
    date: '2026-12-10',
    time: '8:00 PM',
    location: 'SU Venue',
    organizer: 'MU Students Union',
    category: 'Social',
    registered: false,
  },
]

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// turns year, month, day into "YYYY-MM-DD" so we can match events easily
function toDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export default function CalendarPage() {
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedDate, setSelectedDate] = useState(
    toDateKey(today.getFullYear(), today.getMonth(), today.getDate())
  )
  const [onlyMine, setOnlyMine] = useState(false)

  // filter events if the student toggles "My Events"
  const visibleEvents = onlyMine
    ? MOCK_CALENDAR_EVENTS.filter((e) => e.registered)
    : MOCK_CALENDAR_EVENTS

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
  const dayEvents = visibleEvents.filter((e) => e.date === selectedDate)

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
          {onlyMine ? '✦ My Events' : 'All Events'}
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
              const hasEvents = visibleEvents.some((e) => e.date === key)
              const isSelected = selectedDate === key

              return (
                <button
                  key={key}
                  type="button"
                  className={`mu-cal-cell ${isSelected ? 'selected' : ''} ${hasEvents ? 'has-events' : ''}`}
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
          <h3 className="section-title">Events on {selectedDate}</h3>

          {dayEvents.length === 0 ? (
            <div className="card">
              <p className="empty">No events scheduled for this date.</p>
            </div>
          ) : (
            dayEvents.map((ev) => (
              <div key={ev.id} className="card mu-agenda-card">
                <div className="ticket-head">
                  <span className="badge">{ev.category}</span>
                  {ev.registered && <span className="pill pill-good">Registered</span>}
                </div>
                <h4>{ev.title}</h4>
                <p className="organiser">Organized by {ev.organizer}</p>
                <p className="mu-agenda-meta">
                  <strong>{ev.time}</strong> · {ev.location}
                </p>
                <Link className="btn mu-btn-outline btn-small" to={`/events/${ev.id}`}>
                  View details →
                </Link>
              </div>
            ))
          )}
        </div>
      </main>

      {/* Bottom nav bar with Calendar active */}
      <nav className="bottom-navbar">
        <Link className="nav-item" to="/">
          <span className="nav-icon">⌂</span>
          <span className="nav-label">Home</span>
        </Link>
        <Link className="nav-item" to="/my-events">
          <span className="nav-icon">✦</span>
          <span className="nav-label">Events</span>
        </Link>
        <Link className="nav-item active" to="/calendar">
          <span className="nav-icon">⊞</span>
          <span className="nav-label">Calendar</span>
        </Link>
        <Link className="nav-item" to="/profile">
          <span className="nav-icon">☺</span>
          <span className="nav-label">Profile</span>
        </Link>
      </nav>
    </div>
  )
}