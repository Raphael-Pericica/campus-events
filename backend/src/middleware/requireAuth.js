//if the request has a valid session cookie req.user is set to the account and
//the route runs otherwise it replies 401 and the route never runs

const sessionStore = require('../stores/sessionStore');
const userStore = require('../stores/userStore');
const verificationStore = require('../stores/verificationStore');

const SESSION_COOKIE = 'session';

//pulls one cookie out of the Cookie header, "session=abc123; theme=dark".
//express doesnt parse cookies by itself and this saves adding a package for it
function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return null; //badly encoded cookie like "session=%" counts as no cookie
      }
    }
  }
  return null;
}

async function requireAuth(req, res, next) {
  const token = readCookie(req, SESSION_COOKIE);
  const session = await sessionStore.getSession(token);
  const user = session && (await userStore.findUser(session.email));

  if (!user) {
    return res.status(401).json({ error: 'Please log in' });
  }

  req.user = user;
  next();
}

//for routes that also need a verified email like signing up for an event
//put it after requireAuth  router.post('/:id/signup', requireAuth, requireVerified)
//the frontend already forces verification after sign up, but the backend has to
//check too, because anyone can call the API directly without our frontend
async function requireVerified(req, res, next) {
  if (!(await verificationStore.isVerified(req.user.email))) {
    return res.status(403).json({ error: 'Please verify your email first' });
  }
  next();
}

//for public pages that show a bit more when youre logged in (like "you're registered"
//on an event). sets req.user if the cookie is valid, but never replies 401
async function optionalAuth(req, res, next) {
  const token = readCookie(req, SESSION_COOKIE);
  const session = token && (await sessionStore.getSession(token));
  const user = session && (await userStore.findUser(session.email));
  if (user) req.user = user;
  next();
}

module.exports = { requireAuth, requireVerified, optionalAuth, readCookie, SESSION_COOKIE };
