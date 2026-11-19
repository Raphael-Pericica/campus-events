//   POST /api/auth/register  { email, password }  -> creates the account and logs in
//   POST /api/auth/login     { email, password }  -> logs in
//   POST /api/auth/logout                         -> logs out
//   GET  /api/auth/me                             -> the logged in user, or 401
//   GET  /api/auth/profile                        -> same plus name and society
//   PATCH /api/auth/profile  { name }             -> change your name

const express = require('express');
const bcrypt = require('bcryptjs');
const userStore = require('../stores/userStore');
const sessionStore = require('../stores/sessionStore');
const verificationStore = require('../stores/verificationStore');
const societyStore = require('../stores/societyStore');
const rateLimit = require('../middleware/rateLimit');
const emailLimit = require('../middleware/emailLimit');
const { requireAuth, readCookie, SESSION_COOKIE } = require('../middleware/requireAuth');

const router = express.Router();

const MUMAIL_REGEX = /^[^\s@]+@mumail\.ie$/;
const MIN_PASSWORD_LENGTH = 8; //same rules as password reset
const MAX_PASSWORD_BYTES = 72; //bcrypt ignores anything past 72 bytes
const BCRYPT_ROUNDS = 10;

//same message for "no such account" and "wrong password" so the login form
//cant be used to find out which emails have accounts
const LOGIN_FAILED = { error: 'Incorrect email or password' };

//used when the email has no account we still run bcrypt against this, so a
//missing account takes as long to reject as a wrong password otherwise the
//response time would give it away to attackers
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

//max 50 sign ups per device per hour stops someone mass creating accounts
//kept fairly high because everyone on campus Wi-Fi can share the same IP address
const registerLimiter = rateLimit({
  max: 50,
  windowMs: 60 * 60 * 1000,
  message: 'Too many accounts created from this device.',
});

//max 100 failed login attempts per device per 15 minutes kept fairly high because
//everyone on campus Wi-Fi can share the same IP address. Successful logins give their slot back
const loginLimiter = rateLimit({
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: 'Too many login attempts from this device.',
});

//max 10 failed logins per account per 15 minutes from any device this is what
//stops password guessing, Successful logins give their slot back
const loginEmailLimiter = emailLimit({
  max: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Too many failed logins for this account.',
});

function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

//returns an error message if the password breaks the rules, or null if it's fine
function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    return 'Password is too long';
  }
  return null;
}

//what the frontend gets to see about a user never send the password hash
async function publicUser(user) {
  return {
    email: user.email,
    role: user.role,
    verified: await verificationStore.isVerified(user.email),
  };
}

//creates a session and puts its token in the cookie
//ends the session this browser already had so old ones dont stay active
async function logIn(req, res, email) {
  await sessionStore.deleteSession(readCookie(req, SESSION_COOKIE));
  const token = await sessionStore.createSession(email);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true, //javaScript in the page cant read it
    sameSite: 'lax', //not sent on requests started by other websites (CSRF protection)
    secure: process.env.NODE_ENV === 'production', //HTTPS only once deployed
    maxAge: sessionStore.SESSION_LIFETIME_MS,
    path: '/',
  });
}

//POST /register create an account (unverified until they confirm their email code)
router.post('/register', registerLimiter, async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = req.body?.password;

  if (!MUMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Please use your @mumail.ie email address' });
  }

  const problem = passwordProblem(password);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await userStore.createUser({ email, passwordHash });

  if (!user) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  await logIn(req, res, email);
  res.status(201).json({ user: await publicUser(user) });
});

//POST /login check the email and password, then start a session
router.post('/login', loginLimiter, loginEmailLimiter, async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = req.body?.password;

  if (!email || typeof password !== 'string' || !password) {
    req.releaseEmailSlot?.(); //a form mistake isnt a password guess, so dont count it
    return res.status(400).json({ error: 'Please enter your email and password' });
  }

  const user = await userStore.findUser(email);

  //bcrypt.compare runs either way, so both failure cases take the same time
  const hashChecked = user ? user.passwordHash : DUMMY_HASH;
  const isMatch = await bcrypt.compare(password, hashChecked);

  if (!user || !isMatch) {
    return res.status(401).json(LOGIN_FAILED);
  }

  //bcrypt is slow so the password could have been reset while it was running
  //without this check the old password could start a session after the reset
  const current = await userStore.findUser(email);
  if (current?.passwordHash !== hashChecked) {
    return res.status(401).json(LOGIN_FAILED);
  }

  req.releaseEmailSlot?.(); //correct password so this attempt doesnt count towards the limit
  req.releaseIpSlot?.();
  await logIn(req, res, email);
  res.json({ user: await publicUser(user) });
});

//POST /logout end this session and clear the cookie
router.post('/logout', async (req, res) => {
  await sessionStore.deleteSession(readCookie(req, SESSION_COOKIE));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ message: 'Logged out' });
});

//GET /me who is logged in? The frontend calls this when the page loads
router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: await publicUser(req.user) });
});

//GET /profile same as /me plus the name and the society an organiser runs
//kept separate so /me stays exactly { email, role, verified }
router.get('/profile', requireAuth, async (req, res) => {
  const society = req.user.societyId ? await societyStore.findSociety(req.user.societyId) : null;
  res.json({
    user: {
      ...(await publicUser(req.user)),
      name: req.user.name || null,
      societyId: society ? society.id : null,
      societyName: society ? society.name : null,
    },
  });
});

//PATCH /profile { name } change the name organisers see on their attendee list
router.patch('/profile', requireAuth, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name.length > 80) return res.status(400).json({ error: 'Name must be 80 characters or less' });
  req.user.name = name || null; //in memory for now, a column on users once its in supabase
  res.json({ user: { ...(await publicUser(req.user)), name: req.user.name } });
});

module.exports = router;
