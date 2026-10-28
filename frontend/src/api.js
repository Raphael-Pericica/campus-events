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

  //every reply from our API is JSON fall back to {} if it somehow isnt
  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const error = new Error(data.error || 'Something went wrong, please try again')
    error.status = res.status
    throw error
  }
  return data
}

//who is logged in? gives the user or null if nobody is
export async function getMe() {
  try {
    const { user } = await request('/api/auth/me')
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
