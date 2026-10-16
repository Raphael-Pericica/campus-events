//limits how many codes can be requested for a single email address no matter the ip address

function emailLimit({ max, windowMs, message }) {

  const hits = new Map();

  //clean up so its doesnt grow forever
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [email, entry] of hits) {
      if (now - entry.windowStart > windowMs) hits.delete(email);
    }
  }, windowMs);
  cleanup.unref(); 

  return (req, res, next) => {
    //lowercase and uppcase cases
    const email = String(req.body?.email || '').trim().toLowerCase();

    //no email
    if (!email) return next();

    const now = Date.now();
    let entry = hits.get(email);

    //first email or timer has expired
    if (!entry || now - entry.windowStart > windowMs) {
      entry = { count: 0, windowStart: now };
      hits.set(email, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const secondsLeft = Math.ceil((windowMs - (now - entry.windowStart)) / 1000);
      const minutesLeft = Math.ceil(secondsLeft / 60);
      res.set('Retry-After', String(secondsLeft));
      return res.status(429).json({ error: `${message} Try again in ${minutesLeft} minute(s)` });
    }

    next();
  };
}

module.exports = emailLimit;
