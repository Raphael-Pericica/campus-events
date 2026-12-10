//create or edit an event (story 13): details, capacity, sign-up deadline, photo
//id is undefined when creating
import { useState } from 'react'
import { createEvent, getEvent, getSocieties, updateEvent } from '../api'
import Link from '../components/Link'
import { navigate } from '../router'
import { CATEGORIES, fromInputValue, toInputValue } from '../utils/format'
import { useLoad } from '../utils/useLoad'

const EMPTY = {
  title: '',
  description: '',
  category: 'Academic',
  location: '',
  host: '',
  societyId: '',
  startsAt: '',
  endsAt: '',
  capacity: '',
  signupDeadline: '',
  imageUrl: '',
}

function Form({ user, existing, societies }) {
  const [form, setForm] = useState(() =>
    existing
      ? {
          title: existing.title,
          description: existing.description || '',
          category: existing.category,
          location: existing.location,
          host: existing.society && existing.host === existing.society.name ? '' : existing.host || '',
          societyId: existing.society ? String(existing.society.id) : '',
          startsAt: toInputValue(existing.startsAt),
          endsAt: toInputValue(existing.endsAt),
          capacity: existing.capacity ?? '',
          signupDeadline: toInputValue(existing.signupDeadline),
          imageUrl: existing.imageUrl || '',
        }
      : { ...EMPTY, societyId: user.societyId ? String(user.societyId) : '' },
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  //organisers can only post for their own society, admins can pick any
  const allowedSocieties = user.role === 'admin' ? societies : societies.filter((s) => s.id === user.societyId)

  const set = (key) => (e) => {
    const value = e.target.value
    setForm((f) => {
      const next = { ...f, [key]: value }
      //when the start time is picked first, default the end to 2 hours later
      if (key === 'startsAt' && value && !f.endsAt) {
        const end = new Date(new Date(value).getTime() + 2 * 3600000)
        next.endsAt = toInputValue(end.toISOString())
      }
      return next
    })
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    setSaving(true)
    const body = {
      ...form,
      societyId: form.societyId ? Number(form.societyId) : null,
      capacity: form.capacity === '' ? null : Number(form.capacity),
      startsAt: fromInputValue(form.startsAt),
      endsAt: fromInputValue(form.endsAt),
      signupDeadline: fromInputValue(form.signupDeadline),
    }
    try {
      const saved = existing ? await updateEvent(existing.id, body) : await createEvent(body)
      navigate(`/events/${saved.id}`)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form className="card" onSubmit={submit} noValidate>
      <label className="form-field">
        <span>Title *</span>
        <input value={form.title} onChange={set('title')} maxLength={120} required />
      </label>

      <div className="form-grid">
        <label className="form-field">
          <span>Category *</span>
          <select value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Society</span>
          <select value={form.societyId} onChange={set('societyId')}>
            <option value="">None (department, company etc.)</option>
            {allowedSocieties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="form-field">
        <span>Hosted by / speaker</span>
        <input value={form.host} onChange={set('host')} placeholder="e.g. IBM, Careers Office" />
        <small>Optional. Shown as the organiser if there's no society.</small>
      </label>

      <label className="form-field">
        <span>Location *</span>
        <input value={form.location} onChange={set('location')} placeholder="e.g. Callan Hall, North Campus" />
      </label>

      <div className="form-grid">
        <label className="form-field">
          <span>Starts *</span>
          <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} />
        </label>
        <label className="form-field">
          <span>Ends *</span>
          <input type="datetime-local" value={form.endsAt} onChange={set('endsAt')} />
        </label>
      </div>

      <div className="form-grid">
        <label className="form-field">
          <span>Capacity</span>
          <input type="number" min="1" value={form.capacity} onChange={set('capacity')} placeholder="No limit" />
          <small>When it's full, people join a waitlist.</small>
        </label>
        <label className="form-field">
          <span>Sign-up deadline</span>
          <input type="datetime-local" value={form.signupDeadline} onChange={set('signupDeadline')} />
          <small>Optional. Sign-ups also close when it starts.</small>
        </label>
      </div>

      <label className="form-field">
        <span>Description</span>
        <textarea value={form.description} onChange={set('description')} maxLength={4000} />
      </label>

      <label className="form-field">
        <span>Photo link</span>
        <input value={form.imageUrl} onChange={set('imageUrl')} placeholder="https://…" />
        <small>Optional. A photo from a past event or a poster.</small>
      </label>

      {existing && existing.registeredCount > 0 && (
        <p className="msg msg-info">
          {existing.registeredCount} people are registered. If you change the time or place they'll all be told.
        </p>
      )}
      {error && (
        <p className="msg msg-error" role="alert">
          {error}
        </p>
      )}

      <div className="btn-row">
        <button className="btn" disabled={saving}>
          {saving ? 'Saving…' : existing ? 'Save changes' : 'Publish event'}
        </button>
        <Link className="btn btn-outline" to={existing ? `/events/${existing.id}` : '/organiser'}>
          Cancel
        </Link>
      </div>
    </form>
  )
}

export default function EventFormPage({ id, user }) {
  const existing = useLoad(() => (id ? getEvent(id) : Promise.resolve(null)), [id])
  const societies = useLoad(() => getSocieties(), [])

  if (existing.loading || societies.loading) return <p className="empty">Loading…</p>
  const loadError = existing.error || societies.error

  return (
    <div className="page">
      <Link to={id ? `/events/${id}` : '/organiser'} className="back-link">
        ← Back
      </Link>
      <h1>{id ? 'Edit event' : 'New event'}</h1>
      <p className="page-sub">Fields marked * are required.</p>
      {loadError && <p className="msg msg-error">{loadError}</p>}
      {existing.data && !existing.data.canManage && (
        <p className="msg msg-error">Only the organiser of this event can edit it.</p>
      )}
      {!loadError && (!existing.data || existing.data.canManage) && (
        <Form user={user} existing={existing.data} societies={societies.data} />
      )}
    </div>
  )
}