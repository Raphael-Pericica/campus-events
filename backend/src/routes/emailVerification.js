const express = require('express');  //express and crypto are just packages loaded in
const crypto = require('crypto');  //built into node makes random numbers and hashing
const store = require('../stores/verificationStore');  //my own file
const sendEmail = require('../utils/sendEmail');  //my own file aswell

const router = express.Router(); //its a mini app that holds a group of routes

const CODE_LIFETIME_MS = 10 * 60 * 1000; //codes last 10 minutes max
const RESEND_COOLDOWN_MS = 60 * 1000; //wait 60 seconds before sending another
const MAX_ATTEMPTS = 5; //wrong guesses allowed per code

//only maynooth student emails e.g. it looks for mumail in specific
const MUMAIL_REGEX = /^[^\s@]+@mumail\.ie$/;

//allow for upper and lower case 
function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

//stores and makes a fingerprint of the code using the sha256 machine
function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

//POST, create email and send it
router.post('/send', async (req, res) => {
  const email = cleanEmail(req.body?.email); //get the email they sent and tidy it up

  //if its not a mumail email send back an error and stop
  if (!MUMAIL_REGEX.test(email)) {
    return res.status(400).json({ error: 'Please use your @mumail.ie email address' });
  }

  //no point sending a code if they already verified
  if (await store.isVerified(email)) {
    return res.status(400).json({ error: 'This email is already verified' });
  }

  //stop people spamming the send button
  const existing = await store.getCode(email); //check if they already have a code
  if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    //work out how many seconds they have left to wait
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
    codeHash: hashCode(code), //only save the hashed code never the real one
    expiresAt: Date.now() + CODE_LIFETIME_MS, //time it stops working
    attempts: 0, //no wrong guesses yet
    lastSentAt: Date.now(), //used for the 60 second wait
  });

  //email them the real code, this is the only place the real code exists
  await sendEmail({
    to: email,
    subject: 'Your Campus Events verification code',
    text: `Your verification code is: ${code}\n\nIt expires in 10 minutes.`,
  });

  res.json({ message: 'Verification code sent' }); //tell the frontend it worked
});

//POST confirm just check what code they typed in
router.post('/confirm', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const code = String(req.body?.code || '').trim(); //the code they typed in

  //email has to be mumail and code has to be exactly 6 numbers
  if (!MUMAIL_REGEX.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Please provide your email and the 6-digit code' });
  }

  //get the saved code for this email, if theres none they never asked for one
  const record = await store.getCode(email);
  if (!record) {
    return res.status(400).json({ error: 'No code found for this email. Please request a new one' });
  }

  //if its past the expiry time delete it
  if (Date.now() > record.expiresAt) {
    await store.deleteCode(email);
    return res.status(400).json({ error: 'This code has expired. Please request a new one' });
  }

  //too many wrong guesses so get rid of the code, stops people guessing every number
  if (record.attempts >= MAX_ATTEMPTS) {
    await store.deleteCode(email);
    return res.status(429).json({ error: 'Too many wrong attempts. Please request a new code' });
  }

  /*check the code matches the stored one and use timing safe to prevent attackers from
    gaining info like how long a password is based on response time
  */
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(hashCode(code)),
    Buffer.from(record.codeHash),
  );

  //wrong code so add 1 to their attempts and tell them how many tries are left
  if (!isMatch) {
    record.attempts += 1;
    await store.saveCode(email, record);
    const left = MAX_ATTEMPTS - record.attempts;
    return res.status(400).json({ error: `Incorrect code. ${left} attempt(s) left` });
  }

  //if its correct cant use code again
  await store.deleteCode(email);
  await store.markVerified(email); //remember this email is verified

  res.json({ message: 'Email verified' });
});

//lets app.js use these routes
module.exports = router;
