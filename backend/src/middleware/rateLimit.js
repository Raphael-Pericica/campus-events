//limits how many requests one ip address one device can send

//makes a limiter you tell it how many requests are allowed and for how long
function rateLimit({ max, windowMs, message }) {
  
  const hits = new Map();
  
  //every so often clear out old ips so the map doesnt keep growing forever
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) {
      if (now - entry.windowStart > windowMs) hits.delete(ip);
    }
  }, windowMs);
  cleanup.unref();  //dont let this timer stop the server from closing

  //checks how many times its tried if under limit go next
  return (req, res, next) => {
    const ip = req.ip;
    const now = Date.now();
    let entry = hits.get(ip);

    //first request or their time window is over so start counting again
    if (!entry || now - entry.windowStart > windowMs) {
      entry = { count: 0, windowStart: now };
      hits.set(ip, entry);
    }

    entry.count += 1;

    //the route calls this if the request shouldnt count, like a correct login
    //can only give it back once
    let released = false;
    req.releaseIpSlot = () => {
      if (released) return;
      released = true;
      entry.count -= 1;
    };

    //too many requests so block it and tell them how long to wait
    if (entry.count > max) {
      const secondsLeft = Math.ceil((windowMs - (now - entry.windowStart)) / 1000);
      const minutesLeft = Math.ceil(secondsLeft / 60);
      res.set('Retry-After', String(secondsLeft)); //standard header that says how long to wait
      return res.status(429).json({ error: `${message} Try again in ${minutesLeft} minute(s)` });
    }

    next(); //all good carry on to the route
  };
}

module.exports = rateLimit;
