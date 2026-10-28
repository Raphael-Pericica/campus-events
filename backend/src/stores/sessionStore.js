//temp storage

const crypto = require('crypto');

const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; //stay logged in for 7 days

//tokenHash -> { email, expiresAt }
const sessions = new Map();

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

//every hour, remove sessions that have expired so the Map doesnt grow forever
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [tokenHash, session] of sessions) {
    if (now > session.expiresAt) sessions.delete(tokenHash);
  }
}, 60 * 60 * 1000);
cleanup.unref(); //dont keep the process (or the tests) running just for this timer

//starts a session for this email and returns the token to put in the cookie
async function createSession(email) {
  const token = crypto.randomBytes(32).toString('hex'); //256 random bits, impossible to guess
  sessions.set(hashToken(token), { email, expiresAt: Date.now() + SESSION_LIFETIME_MS });
  return token;
}

//looks up the session for a token gives null if it doesnt exist or has expired
async function getSession(token) {
  if (!token) return null;

  const tokenHash = hashToken(token);
  const session = sessions.get(tokenHash);
  if (!session) return null;

  if (Date.now() > session.expiresAt) {
    sessions.delete(tokenHash);
    return null;
  }
  return session;
}

//ends one session (logging out on this device)
async function deleteSession(token) {
  if (token) sessions.delete(hashToken(token));
}

//ends every session for this email (e.g. after a password reset so a stolen
//session cant keep being used once the password has changed)
async function deleteSessionsFor(email) {
  for (const [tokenHash, session] of sessions) {
    if (session.email === email) sessions.delete(tokenHash);
  }
}

module.exports = {
  SESSION_LIFETIME_MS,
  createSession,
  getSession,
  deleteSession,
  deleteSessionsFor,
};
