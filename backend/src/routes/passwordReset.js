//password reset

const express = require('express');
const crypto = require('crypto'); //built into node random codes and hashing
const bcrypt = require('bcryptjs'); //for hashing passwords
const store = require('../stores/passwordStore'); //temp storage for reset codes and passwords
const sessionStore = require('../stores/sessionStore'); // to log the account out everywhere after a reset
const sendEmail = require('../utils/sendEmail');
const rateLimit = require('../middleware/rateLimit');
const emailLimit = require('../middleware/emailLimit'); // per email cap on code requests
const { resetEmail } = require('../utils/emailTemplates');

const router = express.Router();

const CODE_LIFETIME_MS = store.CODE_LIFETIME_MS; //15 minutes, set in passwordStore
const RESEND_COOLDOWN_MS = 60 * 1000; //wait 60 seconds before sending another
const MAX_ATTEMPTS = 5; //wrong guesses allowed per code
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; //bcrypt only looks at the first 72 bytes so anything longer is pointless
const BCRYPT_ROUNDS = 10; //how slow the hashing is 10 is the normal amount

const MUMAIL_REGEX = /^[^\s@]+@mumail\.ie$/; //regex

//same message whether the account exists or not so nobody can use this 
// to find out which emails have accounts
const GENERIC_REPLY = { message: 'If that email has an account, a reset code has been sent' };

//max 5 reset emails per device every 15 mins
const forgotLimiter = rateLimit({
  max: 5,
  windowMs: 15 * 60 * 1000,
  message: 'Too many reset requests from this device.',
});

//max 20 reset attempts per device every 15 mins
const resetLimiter = rateLimit({
  max: 20,
  windowMs: 15 * 60 * 1000,
  message: 'Too many attempts from this device.',
});

//max 5 code emails per email address per hour across all devices
//stops an attacker with many IPs from requesting endless codes for one account
const emailLimiter = emailLimit({
  max: 5,
  windowMs: 60 * 60 * 1000,
  message: 'Too many codes requested for this email.',
});

//tidy the email so upper/lower case and spaces dont matter
function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

//fingerprint of the code so we never store the real one
function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

//POST forgot password so emails a reset code
router.post('/forgot-password', forgotLimiter, emailLimiter, async (req, res) => {
  const email = cleanEmail(req.body?.email);

  if (!MUMAIL_REGEX.test(email)) {
    req.releaseEmailSlot?.(); //not a real email so dont count it against the limit
    return res.status(400).json({ error: 'Please use your @mumail.ie email address' });
  }

  //no account so dont send anything but reply the same so they cant tell
  if (!(await store.userExists(email))) {
    return res.json(GENERIC_REPLY);
  }

  //if they asked less than 60 secs ago just dont send another one
  
  const existing = await store.getResetCode(email);
  if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    return res.json(GENERIC_REPLY);
  }

  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');

  await store.saveResetCode(email, {
    codeHash: hashCode(code),
    expiresAt: Date.now() + CODE_LIFETIME_MS,
    attempts: 0,
    lastSentAt: Date.now(),
  });

  try {
    await sendEmail({ to: email, ...resetEmail(code, CODE_LIFETIME_MS / 60000) });
  } catch (err) {
    //if the email fails and they have an already existing code they can still use this code and it works
    //if there was no older code just deletes the new one
    console.error('Email failed to send:', err.message);
    if (existing) await store.saveResetCode(email, existing);
    else await store.deleteResetCode(email);
    req.releaseEmailSlot?.(); //nothing went out so dont count it
    return res.status(500).json({ error: 'Could not send the email, please try again' });
  }

  res.json(GENERIC_REPLY);
});

//POST reset password checks the code and saves the new password
router.post('/reset-password', resetLimiter, async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const code = String(req.body?.code || '').trim();
  const newPassword = req.body?.newPassword;

  if (!MUMAIL_REGEX.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Please provide your email and the 6-digit code' });
  }

  //password rules checked before the code so a bad password doesnt use up an attempt
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }
  if (Buffer.byteLength(newPassword) > MAX_PASSWORD_BYTES) {
    return res.status(400).json({ error: 'Password is too long' });
  }

  const record = await store.getResetCode(email);
  if (!record) {
    return res.status(400).json({ error: 'Invalid or expired code. Please request a new one' });
  }

  if (Date.now() > record.expiresAt) {
    await store.deleteResetCode(email);
    return res.status(400).json({ error: 'Invalid or expired code. Please request a new one' });
  }

  //use up an attempt before checking the code, done in one step in the store
  //so two requests at once cant both get past the limit
  const attempt = await store.useAttempt(email, MAX_ATTEMPTS);
  if (!attempt) {
    await store.deleteResetCode(email);
    return res.status(429).json({ error: 'Too many wrong attempts. Please request a new code' });
  }

  //timing safe compare same as email verification prevent info gathering
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(hashCode(code)),
    Buffer.from(attempt.codeHash),
  );

  if (!isMatch) {
    const left = MAX_ATTEMPTS - attempt.attempts;

    //if the attempts reach 0 delete the code immediatly and request a new one
    if(left <= 0)
    {
      await store.deleteResetCode(email);
      return res.status(429).json({ error: 'Too many wrong attempts. Please request a new code'});
    }
    return res.status(400).json({ error: `Incorrect code. ${left} attempt(s) left` });
  }

  //code is right so hash the new password with bcrypt and save it
  
  await store.deleteResetCode(email); //code cant be used again, use up the code first so a second request cant use it too
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await store.updatePassword(email, passwordHash);
  await sessionStore.deleteSessionsFor(email); // anyone logged in with the old password gets logged out

  res.json({ message: 'Password updated' });
});

module.exports = router;
