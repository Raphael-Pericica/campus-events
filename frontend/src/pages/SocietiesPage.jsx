//society list and society pages (story 9), with follow buttons (story 8)
import { useState } from 'react'
import { followSociety, getEvents, getSocieties, getSociety, unfollowSociety } from '../api'
import EventCard, { CategoryBadge } from '../components/EventCard'
import Icon from '../components/Icon'
import Link from '../components/Link'
import { navigate } from '../router'
import { useLoad } from '../utils/useLoad'

function FollowButton({ society, user, onChange }) {
  const [busy, setBusy] = useState(false)
  if (!user) {
    return (
      <button className="btn btn-outline btn-small" onClick={() => navigate(`/login?next=/societies/${society.id}`)}>
        Log in to follow
      </button>
    )
  }
  async function toggle(e) {
    e.preventDefault() //the button is inside a link on the list page
    setBusy(true)
    try {
      onChange(await (society.following ? unfollowSociety(society.id) : followSociety(society.id)))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className={`btn btn-small ${society.following ? 'btn-outline' : ''}`} onClick={toggle} disabled={busy}>
      {society.following ? '✓ Following' : '+ Follow'}
    </button>
  )
}

export function SocietiesPage({ user }) {
  const { data, error, loading, setData } = useLoad(() => getSocieties(), [user?.email])
  const [q, setQ] = useState('')
  const list = (data || []).filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div className="page">
      <h1>Societies</h1>
      <p className="page-sub">Follow a society to get an email when they post a new event.</p>
      <div className="search-container">
        <input type="search" placeholder="Search societies…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search societies" />
        <span className="search-icon"><Icon name="search" size={18} /></span>
      </div>
      {loading && <p className="empty">Loading…</p>}
      {error && <p className="msg msg-error">{error}</p>}
      <div className="events-list">
        {list.map((s) => (
          <Link key={s.id} to={`/societies/${s.id}`} className="event-card">
            <div className="event-card-top">
              <CategoryBadge category={s.category} />
              <FollowButton
                society={s}
                user={user}
                onChange={(updated) => setData(data.map((x) => (x.id === updated.id ? updated : x)))}
              />
            </div>
            <h4>{s.name}</h4>
            <p className="organiser">{s.description}</p>
            <div className="event-card-bottom">
              <span className="availability tone-muted">
                {s.followerCount} {s.followerCount === 1 ? 'follower' : 'followers'}
              </span>
              <span className="availability tone-good">{s.upcomingEventCount} upcoming</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function SocietyPage({ id, user }) {
  const society = useLoad(() => getSociety(id), [id, user?.email])
  const events = useLoad(() => getEvents({ society: id, when: 'all' }), [id, user?.email])

  if (society.loading) return <p className="empty">Loading…</p>
  if (society.error) return <p className="msg msg-error page">{society.error}</p>
  const s = society.data
  const upcoming = (events.data || []).filter((e) => !e.isPast)
  const past = (events.data || []).filter((e) => e.isPast).reverse()

  return (
    <div className="page">
      <Link to="/societies" className="back-link">
        ← All societies
      </Link>
      <div className="card">
        <div className="event-card-top">
          <CategoryBadge category={s.category} />
          <FollowButton society={s} user={user} onChange={society.setData} />
        </div>
        <h1 style={{ marginTop: 10 }}>{s.name}</h1>
        <p>{s.description}</p>
        <p className="page-sub" style={{ margin: 0 }}>
          {s.followerCount} followers
          {s.contactEmail && (
            <>
              {' · '}
              <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>
            </>
          )}
          {s.instagram && ` · Instagram ${s.instagram}`}
        </p>
      </div>

      <h3 className="section-title">Upcoming events ({upcoming.length})</h3>
      {upcoming.length === 0 && <p className="empty">Nothing coming up right now.</p>}
      <div className="events-list">
        {upcoming.map((e) => (
          <EventCard key={e.id} event={e} locked={!user} />
        ))}
      </div>

      {past.length > 0 && (
        <>
          <h3 className="section-title" style={{ marginTop: 24 }}>
            Past events
          </h3>
          <div className="events-list">
            {past.map((e) => (
              <EventCard key={e.id} event={e} locked={!user} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}