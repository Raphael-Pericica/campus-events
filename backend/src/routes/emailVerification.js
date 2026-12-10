const express = require('express');  //express and crypto are just packages loaded in
const crypto = require('crypto');  //built into node makes random numbers and hashing
const store = require('../stores/verificationStore');  //my own file
const sendEmail = require('../utils/sendEmail');  //my own file aswell
const rateLimit = require('../middleware/rateLimit'); //limits requests per ip address
const emailLimit = require('../middleware/emailLimit'); // per-email cap on code requests
const { requireAuth } = require('../middleware/requireAuth'); //you verify the account you are logged in to
const { verificationEmail } = require('../utils/emailTemplates'); //the nice looking email

const router = express.Router(); //its a mini app that holds a group of routes

const CODE_LIFETIME_MS = store.CODE_LIFETIME_MS; //10 minutes, set in verificationStore
const RESEND_COOLDOWN_MS = 60 * 1000; //wait 60 seconds before sending another
const MAX_ATTEMPTS = 5; //wrong guesses allowed per code

//max 50 code emails per ip every 15 mins, stops one person spamming lots of different emails
//was 5 but everyone on campus wifi shows up as the same ip so after 5 students everyone else got blocked
//each account still has its own limit (5 codes an hour, 60 secs apart) so this is just to stop floods
const sendLimiter = rateLimit({
  max: 50,
  windowMs: 15 * 60 * 1000,
  message: 'Too many code requests from this device.',
});

//max 100 code checks per ip every 15 mins, stops someone guessing codes across lots of emails
//was 20, raised for the same campus wifi reason, each code still only gets 5 guesses anyway
const confirmLimiter = rateLimit({
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: 'Too many attempts from this device.',
});

//max 5 code emails per email address per hour across all devices
//stops an attacker with many IPs from requesting endless codes for one account
const emailLimiter = emailLimit({
  max: 5,
  windowMs: 60 * 60 * 1000,
  message: 'Too many codes requested for this email.',

  getEmail: (req) => req.user.email, //the logged in account not whatever is in the body
});

//stores and makes a fingerprint of the code using the sha256 machine
function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}


//requireAuth first so logged out requests get turned away and dont use up the ip limit
router.post('/send', requireAuth, sendLimiter, emailLimiter, async (req, res) => {
  const email = req.user.email; //register already checked its a mumail address

  if (await store.isVerified(email)) {
    req.releaseEmailSlot?.();
    return res.status(400).json({ error: 'This email is already verified' });
  }

  //stop people spamming the send button
  const existing = await store.getCode(email);
  if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    req.releaseEmailSlot?.();
    const secondsLeft = Math.ceil(
      (RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt)) / 1000,
    );
    return res
      .status(429)
      .json({ error: `Please wait ${secondsLeft} seconds before requesting a new code` });
  }

  //random 6 digit code using crypto
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');

  //a new code replaces any old one
  await store.saveCode(email, {
    codeHash: hashCode(code),
    expiresAt: Date.now() + CODE_LIFETIME_MS,
    attempts: 0,
    lastSentAt: Date.now(),
  });

  try {
    await sendEmail({
      to: email,
      ...verificationEmail(code, CODE_LIFETIME_MS / 60000), //subject, text and html from the template
    });
  } catch (err) {
    //if the email fails and they have an already existing code they can still use this code and it works
    //if there was no older code just deletes the new one
    console.error('Email failed to send:', err.message);
    if (existing) await store.saveCode(email, existing);
    else await store.deleteCode(email);
    req.releaseEmailSlot?.(); //nothing went out so dont count it
    return res.status(500).json({ error: 'Could not send the email, please try again' });
  }

  res.json({ message: 'Verification code sent' });
});


router.post('/confirm', requireAuth, confirmLimiter, async (req, res) => {
  const email = req.user.email;
  const code = String(req.body?.code || '').trim();

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Please provide the 6-digit code' });
  }

  const record = await store.getCode(email);
  if (!record) {
    return res.status(400).json({ error: 'No code found for this email. Please request a new one' });
  }

  if (Date.now() > record.expiresAt) {
    await store.deleteCode(email);
    return res.status(400).json({ error: 'This code has expired. Please request a new one' });
  }

  //use up an attempt before checking the code, done in one step in the store
  //so two requests at once cant both get past the limit
  const attempt = await store.useAttempt(email, MAX_ATTEMPTS);
  if (!attempt) {
    await store.deleteCode(email);
    return res.status(429).json({ error: 'Too many wrong attempts. Please request a new code' });
  }

  /*check the code matches the stored one and use timing safe to prevent attackers from
    gaining info like how long a password is based on response time*/
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(hashCode(code)),
    Buffer.from(attempt.codeHash),
  );

  if (!isMatch) {
    const left = MAX_ATTEMPTS - attempt.attempts;

    //if the attempts reach 0 delete the code immediatly and request a new one
    if(left <= 0)
    {
      await store.deleteCode(email);
      return res.status(429).json({ error: 'Too many wrong attempts. Please request a new code'});
    }
    return res.status(400).json({ error: `Incorrect code. ${left} attempt(s) left` });
  }

  //if its correct cant use code again
  await store.deleteCode(email);
  await store.markVerified(email);

  res.json({ message: 'Email verified' });
});

module.exports = router;
