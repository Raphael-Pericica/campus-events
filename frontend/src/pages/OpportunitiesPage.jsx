//campus jobs board (stories 11 and 16), uses the existing /api/opportunities from Laoise and Nicholas
//anyone can browse, organisers can post and remove
import { useState } from 'react'
import { createOpportunity, deleteOpportunity, getOpportunities } from '../api'
import { useLoad } from '../utils/useLoad'

function PostForm({ onPosted }) {
  const [form, setForm] = useState({ title: '', category: 'Campus Job', closingDate: '' })
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      await createOpportunity({ ...form, closingDate: form.closingDate || null })
      setForm({ title: '', category: 'Campus Job', closingDate: '' })
      onPosted()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>Post a job</h3>
      <label className="form-field">
        <span>Title</span>
        <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. CS161 Lab Demonstrator" />
      </label>
      <div className="form-grid">
        <label className="form-field">
          <span>Type</span>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option>Campus Job</option>
            <option>Internship</option>
            <option>Volunteering</option>
          </select>
        </label>
        <label className="form-field">
          <span>Closing date</span>
          <input type="date" value={form.closingDate} onChange={(e) => setForm({ ...form, closingDate: e.target.value })} />
        </label>
      </div>
      {error && <p className="msg msg-error">{error}</p>}
      <button className="btn" disabled={!form.title.trim()}>
        Post
      </button>
    </form>
  )
}

export default function OpportunitiesPage({ user }) {
  const [category, setCategory] = useState('')
  const jobs = useLoad(() => getOpportunities({ category, sort: 'closingDate' }), [category])
  const canPost = user && user.role === 'organiser'

  return (
    <div className="page">
      <h1>Campus jobs</h1>
      <p className="page-sub">Lab demonstrators, tutors, library assistants and internships.</p>

      <div className="filter-section">
        {[
          ['', 'All'],
          ['Campus Job', 'Campus jobs'],
          ['Internship', 'Internships'],
        ].map(([value, label]) => (
          <button key={label} type="button" className={`filter-btn ${category === value ? 'active' : ''}`} onClick={() => setCategory(value)}>
            {label}
          </button>
        ))}
      </div>

      {jobs.error && <p className="msg msg-error">{jobs.error}</p>}
      {jobs.data?.length === 0 && <p className="empty">No jobs posted right now.</p>}
      {jobs.data?.map((job) => (
        <div key={job.id} className="card">
          <div className="ticket-head">
            <strong>{job.title}</strong>
            <span className="pill pill-muted">{job.category}</span>
          </div>
          <p className="page-sub" style={{ margin: '6px 0 0' }}>
            {job.closingDate
              ? `Closes ${new Date(`${job.closingDate}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' })}`
              : 'Open until filled'}
          </p>
          {canPost && (
            <button
              className="btn btn-danger btn-small"
              style={{ marginTop: 8 }}
              onClick={() => deleteOpportunity(job.id).then(jobs.reload, () => {})}
            >
              Remove
            </button>
          )}
        </div>
      ))}

      {canPost && <PostForm onPosted={jobs.reload} />}
    </div>
  )
}