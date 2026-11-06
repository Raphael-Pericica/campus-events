//limits how many codes can be requested for a single email address no matter the ip address

//getEmail says where the email comes from, by default the request body
function emailLimit({ max, windowMs, message, getEmail = (req) => req.body?.email }) {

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
    const email = String(getEmail(req) || '').trim().toLowerCase();

    //no email
    if (!email) return next();

    const now = Date.now();
    let entry = hits.get(email);

    //first email or timer has expired
    if (!entry || now - entry.windowStart > windowMs) {
      entry = { count: 0, windowStart: now };
      hits.set(email, entry);
    }

    if (entry.count >= max) {
      const secondsLeft = Math.ceil((windowMs - (now - entry.windowStart)) / 1000);
      const minutesLeft = Math.ceil(secondsLeft / 60);
      res.set('Retry-After', String(secondsLeft));
      return res.status(429).json({ error: `${message} Try again in ${minutesLeft} minute(s)` });
    }
    
    //sent at the same time cant all get past the limit
    entry.count += 1;

    //the route calls this if no email actually went out so the slot is given back
    //can only give it back once
    let released = false;
    req.releaseEmailSlot = () => {
      if (released) return;
      released = true;
      entry.count -= 1;
    };

    next();

  };
}

module.exports = emailLimit;
