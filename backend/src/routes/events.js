//events: the core of the app  find -> sign up -> get reminded -> give feedback
//
//   GET    /api/events                     list (filters: q, category, society, from, to, when)
//   GET    /api/events/mine                events Im registered / waitlisted for         (logged in)
//   GET    /api/events/managed             events I created (admins see all)            (organiser, admin)
//   GET    /api/events/:id                 one event
//   POST   /api/events                     create                                       (organiser, admin)
//   PATCH  /api/events/:id                 edit                                         (owner, admin)
//   POST   /api/events/:id/cancel          cancel, everyone registered gets told        (owner, admin)
//   POST   /api/events/:id/register        sign up, or join the waitlist if its full    (verified)
//   DELETE /api/events/:id/register        cancel my sign up, first on the waitlist moves up
//   GET    /api/events/:id/attendees       who signed up                                (owner, admin)
//   GET    /api/events/:id/attendees.csv   same as a spreadsheet (MSU funding reports)  (owner, admin)
//   POST   /api/events/:id/message         email everyone signed up                     (owner, admin)
//   POST   /api/events/:id/feedback        star rating + comment after the event        (registered)
//   GET    /api/events/:id/feedback        all the feedback                             (owner, admin)

const express = require('express');
const eventStore = require('../stores/eventStore');
const societyStore = require('../stores/societyStore');
const userStore = require('../stores/userStore');
const notify = require('../utils/notify');
const { formatWhen } = require('../utils/eventFormat');
const { requireAuth, requireVerified, optionalAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();

const CATEGORIES = ['Academic', 'Social', 'Sports', 'Workshops', 'Careers', 'Arts'];
const MAX_TITLE = 120;
const MAX_DESCRIPTION = 4000;
const MAX_CAPACITY = 10000;

const canCreateEvents = [requireAuth, requireRole('organiser', 'admin')];

// ---------- helpers ----------

function isText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

//turns anything date like into an ISO string, or null if its not a real date
function toIso(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function canManage(user, event) {
  return Boolean(user) && (user.role === 'admin' || event.createdBy === user.email);
}

//checks the body of a create or edit, returns { error } or { changes }
//partial = true for edits, where every field is optional
async function readEventBody(body, user, partial, existing = null) {
  const b = body || {};
  const changes = {};

  const has = (key) => b[key] !== undefined;

  if (!partial || has('title')) {
    if (!isText(b.title)) return { error: 'Title is required' };
    if (b.title.trim().length > MAX_TITLE) return { error: `Title must be ${MAX_TITLE} characters or less` };
    changes.title = b.title.trim();
  }

  if (has('description') || !partial) {
    if (b.description != null && typeof b.description !== 'string') return { error: 'Description must be text' };
    const description = (b.description || '').trim();
    if (description.length > MAX_DESCRIPTION) return { error: 'Description is too long' };
    changes.description = description;
  }

  if (!partial || has('category')) {
    if (!CATEGORIES.includes(b.category)) {
      return { error: `Category must be one of: ${CATEGORIES.join(', ')}` };
    }
    changes.category = b.category;
  }

  if (!partial || has('location')) {
    if (!isText(b.location)) return { error: 'Location is required' };
    changes.location = b.location.trim();
  }

  if (has('host') || !partial) {
    if (b.host != null && typeof b.host !== 'string') return { error: 'Host must be text' };
    changes.host = (b.host || '').trim() || null;
  }

  if (has('imageUrl') || !partial) {
    const url = typeof b.imageUrl === 'string' ? b.imageUrl.trim() : '';
    if (url && !/^https?:\/\//i.test(url)) return { error: 'Image must be a http(s) link' };
    changes.imageUrl = url || null;
  }

  if (!partial || has('startsAt')) {
    changes.startsAt = toIso(b.startsAt);
    if (!changes.startsAt) return { error: 'Start time is required' };
  }

  if (!partial || has('endsAt')) {
    changes.endsAt = toIso(b.endsAt);
    if (!changes.endsAt) return { error: 'End time is required' };
  }

  const startsAt = changes.startsAt || existing?.startsAt;
  const endsAt = changes.endsAt || existing?.endsAt;
  if (new Date(endsAt) <= new Date(startsAt)) return { error: 'The event has to end after it starts' };
  //only check this when the start time is new, so editing the description of an
  //event thats already on doesnt fail because the form sent the old start time back
  if (changes.startsAt && changes.startsAt !== existing?.startsAt && new Date(changes.startsAt) < new Date()) {
    return { error: 'The event cannot start in the past' };
  }

  if (has('capacity') || !partial) {
    if (b.capacity === null || b.capacity === undefined || b.capacity === '') {
      changes.capacity = null; //no limit
    } else {
      const capacity = Number(b.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
        return { error: `Capacity must be a whole number between 1 and ${MAX_CAPACITY}, or empty for no limit` };
      }
      changes.capacity = capacity;
    }
  }

  if (has('signupDeadline') || !partial) {
    if (b.signupDeadline === null || b.signupDeadline === undefined || b.signupDeadline === '') {
      changes.signupDeadline = null;
    } else {
      changes.signupDeadline = toIso(b.signupDeadline);
      if (!changes.signupDeadline) return { error: 'Sign-up deadline must be a valid date' };
      if (new Date(changes.signupDeadline) > new Date(startsAt)) {
        return { error: 'The sign-up deadline has to be before the event starts' };
      }
    }
  }

  if (has('societyId') || !partial) {
    if (b.societyId === null || b.societyId === undefined || b.societyId === '') {
      changes.societyId = null;
    } else {
      const society = await societyStore.findSociety(b.societyId);
      if (!society) return { error: 'That society does not exist' };
      //organisers can only post for their own society, admins can post for any
      if (user.role !== 'admin' && user.societyId !== society.id) {
        return { error: 'You can only post events for your own society' };
      }
      changes.societyId = society.id;
    }
  }

  return { changes };
}

//what the frontend sees about an event, with counts and (if logged in) your own sign up
async function present(event, user) {
  const regs = await eventStore.registrationsForEvent(event.id);
  const registered = regs.filter((r) => r.status === 'registered');
  const waitlisted = regs.filter((r) => r.status === 'waitlisted');
  const society = event.societyId ? await societyStore.findSociety(event.societyId) : null;
  const ratings = await eventStore.feedbackForEvent(event.id);
  const now = Date.now();

  const started = now >= new Date(event.startsAt).getTime();
  const deadlinePassed = event.signupDeadline && now > new Date(event.signupDeadline).getTime();

  const out = {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category,
    location: event.location,
    host: event.host || society?.name || null,
    society: society ? { id: society.id, name: society.name } : null,
    imageUrl: event.imageUrl || null,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    signupDeadline: event.signupDeadline,
    capacity: event.capacity,
    status: event.status,
    cancelReason: event.cancelReason || null,
    registeredCount: registered.length,
    waitlistCount: waitlisted.length,
    spotsLeft: event.capacity == null ? null : Math.max(0, event.capacity - registered.length),
    isPast: now > new Date(event.endsAt).getTime(),
    hasStarted: started,
    signupOpen: event.status === 'scheduled' && !started && !deadlinePassed,
    averageRating: ratings.length
      ? Math.round((ratings.reduce((sum, f) => sum + f.rating, 0) / ratings.length) * 10) / 10
      : null,
    ratingCount: ratings.length,
    canManage: canManage(user, event),
    myRegistration: null,
    myFeedback: null,
  };

  if (user) {
    const mine = regs.find((r) => r.email === user.email && r.status !== 'cancelled');
    if (mine) {
      out.myRegistration = {
        status: mine.status,
        waitlistPosition: mine.status === 'waitlisted' ? waitlisted.indexOf(mine) + 1 : null,
      };
    }
    const fb = ratings.find((f) => f.email === user.email);
    if (fb) out.myFeedback = { rating: fb.rating, comment: fb.comment };
  }

  return out;
}

//loads the event from :id or replies 404
async function loadEvent(req, res, next) {
  const event = await eventStore.findEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  req.event = event;
  next();
}

//only the organiser who made it, or an admin
function requireManager(req, res, next) {
  if (!canManage(req.user, req.event)) {
    return res.status(403).json({ error: 'Only the organiser of this event can do this' });
  }
  next();
}

function searchText(value) {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
}

// ---------- list + view ----------

router.get('/', optionalAuth, async (req, res) => {
  const q = searchText(req.query.q);
  const category = typeof req.query.category === 'string' && req.query.category !== 'All' ? req.query.category : null;
  const societyId = req.query.society ? Number(req.query.society) : null;
  const from = toIso(req.query.from);
  const to = req.query.to ? toIso(`${req.query.to}T23:59:59`) : null; //"to" a date includes that whole day
  const when = ['upcoming', 'past', 'all'].includes(req.query.when) ? req.query.when : 'upcoming';
  const now = Date.now();

  const societies = await societyStore.listSocieties();
  const societyName = (id) => societies.find((s) => s.id === id)?.name || '';

  const list = (await eventStore.listEvents()).filter((event) => {
    const ended = new Date(event.endsAt).getTime() < now;
    if (when === 'upcoming' && ended) return false;
    if (when === 'past' && !ended) return false;
    if (category && event.category !== category) return false;
    if (societyId && event.societyId !== societyId) return false;
    if (from && event.endsAt < from) return false;
    if (to && event.startsAt > to) return false;
    if (q) {
      const haystack = [event.title, event.description, event.host, event.location, societyName(event.societyId)]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => (when === 'past' ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)));

  res.json(await Promise.all(list.map((event) => present(event, req.user))));
});

router.get('/categories', (req, res) => {
  res.json(CATEGORIES);
});

//my sign ups, including past ones so I can leave feedback
router.get('/mine', requireAuth, async (req, res) => {
  const regs = (await eventStore.registrationsForUser(req.user.email)).filter((r) => r.status !== 'cancelled');
  const out = [];
  for (const r of regs) {
    const event = await eventStore.findEvent(r.eventId);
    if (event) out.push(await present(event, req.user));
  }
  out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  res.json(out);
});

router.get('/managed', canCreateEvents, async (req, res) => {
  const list = (await eventStore.listEvents()).filter((e) => canManage(req.user, e));
  list.sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  res.json(await Promise.all(list.map((event) => present(event, req.user))));
});

router.get('/:id', optionalAuth, loadEvent, async (req, res) => {
  res.json(await present(req.event, req.user));
});

// ---------- organiser: create, edit, cancel ----------

router.post('/', canCreateEvents, async (req, res) => {
  const { error, changes } = await readEventBody(req.body, req.user, false);
  if (error) return res.status(400).json({ error });

  const event = await eventStore.createEvent({ ...changes, createdBy: req.user.email });

  //tell the people who follow this society
  if (event.societyId) {
    const society = await societyStore.findSociety(event.societyId);
    const followers = (await societyStore.followersOf(event.societyId)).filter((e) => e !== req.user.email);
    await notify(followers, {
      title: `New event from ${society.name}: ${event.title}`,
      body: `${formatWhen(event.startsAt)} at ${event.location}.\nOpen Campus Events to sign up.`,
      eventId: event.id,
    });
  }

  res.status(201).json(await present(event, req.user));
});

router.patch('/:id', requireAuth, loadEvent, requireManager, async (req, res) => {
  if (req.event.status === 'cancelled') {
    return res.status(400).json({ error: 'A cancelled event cannot be edited' });
  }

  const { error, changes } = await readEventBody(req.body, req.user, true, req.event);
  if (error) return res.status(400).json({ error });

  const regs = await eventStore.registrationsForEvent(req.event.id);
  const registeredCount = regs.filter((r) => r.status === 'registered').length;
  if (changes.capacity != null && changes.capacity < registeredCount) {
    return res.status(400).json({
      error: `Capacity can't be lower than the ${registeredCount} people already registered`,
    });
  }

  const before = { ...req.event };
  const event = await eventStore.updateEvent(req.event.id, changes);

  //more room now, so move people up from the waitlist
  const promoted = await eventStore.fillFromWaitlist(event.id);
  for (const r of promoted) {
    await notify([r.email], {
      title: `You're in: ${event.title}`,
      body: `A spot opened up and you've been moved off the waitlist.\n${formatWhen(event.startsAt)} at ${event.location}.`,
      eventId: event.id,
    });
  }

  //tell everyone if the time or place changed
  const moved =
    before.startsAt !== event.startsAt || before.endsAt !== event.endsAt || before.location !== event.location;
  if (moved) {
    const people = regs.filter((r) => r.status !== 'cancelled').map((r) => r.email);
    await notify(people, {
      title: `Event updated: ${event.title}`,
      body: `The time or place has changed. It's now ${formatWhen(event.startsAt)} at ${event.location}.`,
      eventId: event.id,
    });
  }

  res.json(await present(event, req.user));
});

router.post('/:id/cancel', requireAuth, loadEvent, requireManager, async (req, res) => {
  if (req.event.status === 'cancelled') {
    return res.status(409).json({ error: 'This event is already cancelled' });
  }

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
  const event = await eventStore.updateEvent(req.event.id, { status: 'cancelled', cancelReason: reason || null });

  const people = (await eventStore.registrationsForEvent(event.id))
    .filter((r) => r.status !== 'cancelled')
    .map((r) => r.email);
  await notify(people, {
    title: `Cancelled: ${event.title}`,
    body: `${event.title} on ${formatWhen(event.startsAt)} has been cancelled.${reason ? `\nReason: ${reason}` : ''}`,
    eventId: event.id,
  });

  res.json(await present(event, req.user));
});

// ---------- students: sign up ----------

router.post('/:id/register', requireAuth, requireVerified, loadEvent, async (req, res) => {
  const view = await present(req.event, req.user);

  if (req.event.status === 'cancelled') return res.status(400).json({ error: 'This event has been cancelled' });
  if (view.hasStarted) return res.status(400).json({ error: 'This event has already started' });
  if (!view.signupOpen) return res.status(400).json({ error: 'Sign-ups for this event have closed' });
  if (view.myRegistration) {
    return res.status(409).json({
      error: view.myRegistration.status === 'waitlisted' ? "You're already on the waitlist" : "You're already registered",
    });
  }

  const registration = await eventStore.register(req.event.id, req.user.email);
  res.status(201).json({ status: registration.status, event: await present(req.event, req.user) });
});

router.delete('/:id/register', requireAuth, loadEvent, async (req, res) => {
  if (req.event.status === 'scheduled' && Date.now() >= new Date(req.event.startsAt).getTime()) {
    return res.status(400).json({ error: 'This event has already started' });
  }

  const result = await eventStore.cancelRegistration(req.event.id, req.user.email);
  if (!result) return res.status(404).json({ error: "You're not registered for this event" });

  if (result.promoted && req.event.status === 'scheduled') {
    await notify([result.promoted.email], {
      title: `You're in: ${req.event.title}`,
      body: `A spot opened up and you've been moved off the waitlist.\n${formatWhen(req.event.startsAt)} at ${req.event.location}.`,
      eventId: req.event.id,
    });
  }

  res.json({ message: 'Your registration was cancelled', event: await present(req.event, req.user) });
});

// ---------- organiser: attendees, messages ----------

async function attendeeList(event) {
  const regs = (await eventStore.registrationsForEvent(event.id)).filter((r) => r.status !== 'cancelled');
  const out = [];
  for (const r of regs) {
    const user = await userStore.findUser(r.email);
    out.push({
      email: r.email,
      name: user?.name || null,
      status: r.status,
      registeredAt: new Date(r.createdAt).toISOString(),
    });
  }
  return out;
}

router.get('/:id/attendees', requireAuth, loadEvent, requireManager, async (req, res) => {
  const attendees = await attendeeList(req.event);
  const registered = attendees.filter((a) => a.status === 'registered');
  res.json({
    counts: {
      capacity: req.event.capacity,
      registered: registered.length,
      waitlisted: attendees.length - registered.length,
    },
    attendees,
  });
});

router.get('/:id/attendees.csv', requireAuth, loadEvent, requireManager, async (req, res) => {
  const attendees = await attendeeList(req.event);
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Email', 'Name', 'Status', 'Registered at']]
    .concat(attendees.map((a) => [a.email, a.name, a.status, a.registeredAt]))
    .map((row) => row.map(cell).join(','));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="event-${req.event.id}-attendees.csv"`);
  res.send(rows.join('\r\n'));
});

router.post('/:id/message', requireAuth, loadEvent, requireManager, async (req, res) => {
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!subject || !message) return res.status(400).json({ error: 'Subject and message are required' });
  if (subject.length > 150 || message.length > 3000) return res.status(400).json({ error: 'Message is too long' });

  const people = (await eventStore.registrationsForEvent(req.event.id))
    .filter((r) => r.status === 'registered' || (req.body?.includeWaitlist && r.status === 'waitlisted'))
    .map((r) => r.email);

  await notify(people, { title: `${req.event.title}: ${subject}`, body: message, eventId: req.event.id });
  res.json({ message: `Sent to ${people.length} ${people.length === 1 ? 'person' : 'people'}`, sent: people.length });
});

// ---------- feedback ----------

router.post('/:id/feedback', requireAuth, loadEvent, async (req, res) => {
  const rating = Number(req.body?.rating);
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be 1 to 5 stars' });
  }
  if (comment.length > 1000) return res.status(400).json({ error: 'Comment must be 1000 characters or less' });
  if (req.event.status === 'cancelled') return res.status(400).json({ error: 'This event was cancelled' });
  if (Date.now() < new Date(req.event.startsAt).getTime()) {
    return res.status(400).json({ error: 'You can leave feedback once the event has started' });
  }

  const registration = await eventStore.findRegistration(req.event.id, req.user.email);
  if (!registration || registration.status !== 'registered') {
    return res.status(403).json({ error: 'Only people who registered can leave feedback' });
  }

  await eventStore.saveFeedback(req.event.id, req.user.email, rating, comment);
  res.status(201).json({ message: 'Thanks for your feedback', event: await present(req.event, req.user) });
});

//comments are anonymous to the organiser, they only see the rating and text
router.get('/:id/feedback', requireAuth, loadEvent, requireManager, async (req, res) => {
  const list = await eventStore.feedbackForEvent(req.event.id);
  const breakdown = [1, 2, 3, 4, 5].map((stars) => list.filter((f) => f.rating === stars).length);
  res.json({
    averageRating: list.length ? Math.round((list.reduce((s, f) => s + f.rating, 0) / list.length) * 10) / 10 : null,
    count: list.length,
    breakdown,
    comments: list
      .filter((f) => f.comment)
      .map((f) => ({ rating: f.rating, comment: f.comment, createdAt: new Date(f.createdAt).toISOString() })),
  });
});

module.exports = router;
module.exports.CATEGORIES = CATEGORIES;
