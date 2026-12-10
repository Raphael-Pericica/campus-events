//logged in sessions
//uses the supabase sessions table when backend/.env has the supabase keys,
//otherwise (tests, or no .env) keeps them in memory like before
//only a sha256 of the cookie token is ever stored, so a leaked table cant be used to log in

const crypto = require('crypto');
const supabase = require('../db/supabase');
const { check, toMs } = require('../db/helpers');
const userStore = require('./userStore');

const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; //stay logged in for 7 days
const CLEANUP_MS = 60 * 60 * 1000; //remove expired sessions every hour

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function newToken() {
  return crypto.randomBytes(32).toString('hex'); //256 random bits, impossible to guess
}

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

//tokenHash -> { email, expiresAt }
const sessions = new Map();

const memory = {
  //starts a session for this email and returns the token to put in the cookie
  async createSession(email) {
    const token = newToken();
    sessions.set(hashToken(token), { email, expiresAt: Date.now() + SESSION_LIFETIME_MS });
    return token;
  },

  //looks up the session for a token gives null if it doesnt exist or has expired
  async getSession(token) {
    if (!token) return null;

    const tokenHash = hashToken(token);
    const session = sessions.get(tokenHash);
    if (!session) return null;

    if (Date.now() > session.expiresAt) {
      sessions.delete(tokenHash);
      return null;
    }
    return session;
  },

  //ends one session (logging out on this device)
  async deleteSession(token) {
    if (token) sessions.delete(hashToken(token));
  },

  //ends every session for this email (e.g. after a password reset so a stolen
  //session cant keep being used once the password has changed)
  async deleteSessionsFor(email) {
    for (const [tokenHash, session] of sessions) {
      if (session.email === email) sessions.delete(tokenHash);
    }
  },

  async deleteExpired() {
    const now = Date.now();
    for (const [tokenHash, session] of sessions) {
      if (now > session.expiresAt) sessions.delete(tokenHash);
    }
  },
};

// ---------------------------------------------------------------------------
// supabase (public.sessions, linked to public.users by user_id)
// ---------------------------------------------------------------------------

const db = {
  async createSession(email) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error(`sessionStore.createSession: no account for ${email}`);

    const token = newToken();
    const { error } = await supabase.from('sessions').insert({
      token_hash: hashToken(token),
      user_id: user.id,
      expires_at: new Date(Date.now() + SESSION_LIFETIME_MS).toISOString(),
    });
    check(error, 'sessionStore.createSession');
    return token;
  },

  //gives { email, expiresAt } like the in memory version, the email comes from the users row
  async getSession(token) {
    if (!token) return null;

    const tokenHash = hashToken(token);
    const { data, error } = await supabase
      .from('sessions')
      .select('expires_at, users(email)')
      .eq('token_hash', tokenHash)
      .maybeSingle();
    check(error, 'sessionStore.getSession');
    if (!data || !data.users) return null;

    const expiresAt = toMs(data.expires_at);
    if (Date.now() > expiresAt) {
      await supabase.from('sessions').delete().eq('token_hash', tokenHash);
      return null;
    }
    return { email: data.users.email, expiresAt };
  },

  async deleteSession(token) {
    if (!token) return;
    const { error } = await supabase.from('sessions').delete().eq('token_hash', hashToken(token));
    check(error, 'sessionStore.deleteSession');
  },

  async deleteSessionsFor(email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase.from('sessions').delete().eq('user_id', user.id);
    check(error, 'sessionStore.deleteSessionsFor');
  },

  async deleteExpired() {
    const { error } = await supabase.from('sessions').delete().lt('expires_at', new Date().toISOString());
    check(error, 'sessionStore.deleteExpired');
  },
};

const store = supabase ? db : memory;

//every hour, remove sessions that have expired so the table / Map doesnt grow forever
const cleanup = setInterval(() => {
  store.deleteExpired().catch((err) => console.error('session cleanup failed:', err.message));
}, CLEANUP_MS);
cleanup.unref(); //dont keep the process (or the tests) running just for this timer

module.exports = {
  SESSION_LIFETIME_MS,
  createSession: store.createSession,
  getSession: store.getSession,
  deleteSession: store.deleteSession,
  deleteSessionsFor: store.deleteSessionsFor,
};
