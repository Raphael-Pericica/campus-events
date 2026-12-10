//all calls to the backend go through here, so every page handles errors the same way
//the session cookie is sent automatically by the browser

async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    //fetch only throws when it cant reach the server at all
    throw new Error("Can't reach the server. Is the backend running?")
  }

  //502 is what the dev server (vite) replies when the backend isnt running
  if (res.status === 502) throw new Error("Can't reach the server. Is the backend running?")

  //every reply from our API is JSON fall back to {} if it somehow isnt
  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const error = new Error(data.error || 'Something went wrong, please try again')
    error.status = res.status
    throw error
  }
  return data
}

//who is logged in? gives the user (with their name and society) or null if nobody is
export async function getMe() {
  try {
    const { user } = await request('/api/auth/profile')
    return user
  } catch (error) {
    if (error.status === 401) return null
    throw error
  }
}

export async function login(email, password) {
  const { user } = await request('/api/auth/login', { method: 'POST', body: { email, password } })
  return user
}

export async function register(email, password) {
  const { user } = await request('/api/auth/register', { method: 'POST', body: { email, password } })
  return user
}

export async function logout() {
  await request('/api/auth/logout', { method: 'POST' })
}

//emails a 6 digit code to this address
export async function sendVerificationCode(email) {
  await request('/api/auth/verify-email/send', { method: 'POST', body: { email } })
}

//checks the code they typed throws with the backends message if its wrong or expired
export async function confirmVerificationCode(email, code) {
  await request('/api/auth/verify-email/confirm', { method: 'POST', body: { email, code } })
}

//asks for a password reset code the backend gives the same reply whether or not
//the account exists (so nobody can check which emails have accounts), so we just
//pass that message on
export async function forgotPassword(email) {
  const { message } = await request('/api/auth/forgot-password', { method: 'POST', body: { email } })
  return message
}

//sets a new password using the emailed code
export async function resetPassword(email, code, newPassword) {
  await request('/api/auth/reset-password', { method: 'POST', body: { email, code, newPassword } })
}

//builds a url like /api/events?society=2&when=all and skips anything left empty
function withQuery(path, params = {}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, value)
  }
  const text = query.toString()
  return text ? `${path}?${text}` : path
}

//events
//filters can be q, category, society, from, to and when ('upcoming', 'past' or 'all')
export function getEvents(filters) {
  return request(withQuery('/api/events', filters))
}

export function getEvent(id) {
  return request(`/api/events/${id}`)
}

//events you registered for or are on the waitlist for
export function getMyEvents() {
  return request('/api/events/mine')
}

//events an organiser runs
export function getManagedEvents() {
  return request('/api/events/managed')
}

export function createEvent(event) {
  return request('/api/events', { method: 'POST', body: event })
}

export function updateEvent(id, changes) {
  return request(`/api/events/${id}`, { method: 'PATCH', body: changes })
}

export function cancelEvent(id, reason) {
  return request(`/api/events/${id}/cancel`, { method: 'POST', body: { reason } })
}

//gives back { status, event } status is 'registered' or 'waitlisted' if its full
export function registerForEvent(id) {
  return request(`/api/events/${id}/register`, { method: 'POST' })
}

export function cancelRegistration(id) {
  return request(`/api/events/${id}/register`, { method: 'DELETE' })
}

export function getAttendees(id) {
  return request(`/api/events/${id}/attendees`)
}

//not a fetch, just the link for the download button, the browser sends the cookie itself
export function attendeesCsvLink(id) {
  return `/api/events/${id}/attendees.csv`
}

export function messageAttendees(id, subject, message) {
  return request(`/api/events/${id}/message`, { method: 'POST', body: { subject, message } })
}

export function sendFeedback(id, rating, comment) {
  return request(`/api/events/${id}/feedback`, { method: 'POST', body: { rating, comment } })
}

export function getFeedback(id) {
  return request(`/api/events/${id}/feedback`)
}

//societies
export function getSocieties() {
  return request('/api/societies')
}

export function getSociety(id) {
  return request(`/api/societies/${id}`)
}

//both give back the society so the follow button can update straight away
export function followSociety(id) {
  return request(`/api/societies/${id}/follow`, { method: 'POST' })
}

export function unfollowSociety(id) {
  return request(`/api/societies/${id}/follow`, { method: 'DELETE' })
}

//notifications
export function getNotifications() {
  return request('/api/notifications')
}

export function markNotificationsRead() {
  return request('/api/notifications/read', { method: 'POST' })
}

//opportunities
//filters can be category, title, sort ('closingDate') and order ('desc')
export function getOpportunities(filters) {
  return request(withQuery('/api/opportunities', filters))
}

export function createOpportunity(job) {
  return request('/api/opportunities', { method: 'POST', body: job })
}

export function deleteOpportunity(id) {
  return request(`/api/opportunities/${id}`, { method: 'DELETE' })
}

//profile and organiser applications
//gives back { user } with the new name
export function updateProfile(name) {
  return request('/api/auth/profile', { method: 'PATCH', body: { name } })
}

//form has societyName, role and reason
export function applyToOrganise(form) {
  return request('/api/organiser-applications', { method: 'POST', body: form })
}

export function getMyApplications() {
  return request('/api/organiser-applications/mine')
}

//admin only
//status can be 'pending', 'approved' or 'rejected', leave it out to get all of them
export function getApplications(status) {
  return request(withQuery('/api/organiser-applications', { status }))
}

export function approveApplication(id) {
  return request(`/api/organiser-applications/${id}/approve`, { method: 'POST' })
}

export function rejectApplication(id, note) {
  return request(`/api/organiser-applications/${id}/reject`, { method: 'POST', body: { note } })
}

export function getAdminStats() {
  return request('/api/admin/stats')
}

export function getUsers() {
  return request('/api/admin/users')
}

//emails can have characters like + in them so they get encoded for the url
export function setUserRole(email, role) {
  return request(`/api/admin/users/${encodeURIComponent(email)}/role`, { method: 'PATCH', body: { role } })
}
