//temp storage for events, registrations and feedback
//same idea as the other stores: async functions so swapping to supabase later
//only changes this file and not the routes
//the matching tables are events, event_registrations and event_feedback in supabase/schema.sql

let events = [];        //{ id, title, description, category, societyId, host, location, startsAt, endsAt, capacity, signupDeadline, imageUrl, status, createdBy, createdAt, updatedAt }
let registrations = []; //{ id, eventId, email, status: registered|waitlisted|cancelled, remindedAt, createdAt }
let feedback = [];      //{ eventId, email, rating, comment, createdAt }
let nextEventId = 1;
let nextRegistrationId = 1;

// ---------- events ----------

async function createEvent(data) {
  const now = Date.now();
  const event = {
    id: nextEventId++,
    status: 'scheduled',
    createdAt: now,
    updatedAt: now,
    ...data,
  };
  events.push(event);
  return event;
}

async function findEvent(id) {
  return events.find((event) => event.id === Number(id));
}

async function listEvents() {
  return [...events];
}

//only the fields that are passed are changed
async function updateEvent(id, changes) {
  const event = await findEvent(id);
  if (!event) return null;
  Object.assign(event, changes, { updatedAt: Date.now() });
  return event;
}

// ---------- registrations ----------

//the registration this person has for this event (any status), or undefined
async function findRegistration(eventId, email) {
  return registrations.find((r) => r.eventId === Number(eventId) && r.email === email);
}

async function registrationsForEvent(eventId) {
  return registrations
    .filter((r) => r.eventId === Number(eventId))
    .sort((a, b) => a.createdAt - b.createdAt || a.id - b.id);
}

async function registrationsForUser(email) {
  return registrations.filter((r) => r.email === email);
}

async function allRegistrations() {
  return [...registrations];
}

//signs someone up, registered if theres room, waitlisted if its full
//the capacity check and the insert happen with no await in between, so two
//people asking for the last spot at the same time cant both get it
//(in supabase this would be a single sql function like use_verification_attempt)
async function register(eventId, email) {
  const event = events.find((e) => e.id === Number(eventId));
  const taken = registrations.filter((r) => r.eventId === event.id && r.status === 'registered').length;
  const full = event.capacity != null && taken >= event.capacity;
  const status = full ? 'waitlisted' : 'registered';

  const existing = registrations.find((r) => r.eventId === event.id && r.email === email);
  if (existing) {
    //signing up again after cancelling, they go to the back of the queue
    existing.status = status;
    existing.createdAt = Date.now();
    return existing;
  }

  const registration = {
    id: nextRegistrationId++,
    eventId: event.id,
    email,
    status,
    remindedAt: null,
    createdAt: Date.now(),
  };
  registrations.push(registration);
  return registration;
}

//cancels a registration, and if that freed a spot moves the first person on the
//waitlist up. returns { registration, promoted } (promoted is null if nobody moved up)
async function cancelRegistration(eventId, email) {
  const registration = registrations.find((r) => r.eventId === Number(eventId) && r.email === email);
  if (!registration || registration.status === 'cancelled') return null;

  const freedSpot = registration.status === 'registered';
  registration.status = 'cancelled';

  let promoted = null;
  if (freedSpot) {
    promoted = registrations
      .filter((r) => r.eventId === Number(eventId) && r.status === 'waitlisted')
      .sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)[0] || null;
    if (promoted) promoted.status = 'registered';
  }
  return { registration, promoted };
}

//if the organiser raises the capacity, fill the new spots from the waitlist
//returns the registrations that moved up
async function fillFromWaitlist(eventId) {
  const event = await findEvent(eventId);
  const list = await registrationsForEvent(eventId);
  const promoted = [];
  let taken = list.filter((r) => r.status === 'registered').length;
  for (const r of list) {
    if (r.status !== 'waitlisted') continue;
    if (event.capacity != null && taken >= event.capacity) break;
    r.status = 'registered';
    taken++;
    promoted.push(r);
  }
  return promoted;
}

async function markReminded(registration) {
  registration.remindedAt = Date.now();
}

// ---------- feedback ----------

//one review per person per event, sending again replaces it
async function saveFeedback(eventId, email, rating, comment) {
  const existing = feedback.find((f) => f.eventId === Number(eventId) && f.email === email);
  if (existing) {
    Object.assign(existing, { rating, comment, createdAt: Date.now() });
    return existing;
  }
  const entry = { eventId: Number(eventId), email, rating, comment, createdAt: Date.now() };
  feedback.push(entry);
  return entry;
}

async function feedbackForEvent(eventId) {
  return feedback.filter((f) => f.eventId === Number(eventId)).sort((a, b) => b.createdAt - a.createdAt);
}

//only the tests use this, so each test file starts with an empty list
async function reset() {
  events = [];
  registrations = [];
  feedback = [];
  nextEventId = 1;
  nextRegistrationId = 1;
}

module.exports = {
  createEvent,
  findEvent,
  listEvents,
  updateEvent,
  findRegistration,
  registrationsForEvent,
  registrationsForUser,
  allRegistrations,
  register,
  cancelRegistration,
  fillFromWaitlist,
  markReminded,
  saveFeedback,
  feedbackForEvent,
  reset,
};
