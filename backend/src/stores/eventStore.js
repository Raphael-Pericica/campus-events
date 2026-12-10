//events, registrations and feedback
//uses the supabase events, event_registrations and event_feedback tables when
//backend/.env has the keys, otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toId, toMs, toIso, noReset } = require('../db/helpers');
const userStore = require('./userStore');

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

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
//(the supabase version uses the register_for_event sql function)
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

// ---------------------------------------------------------------------------
// supabase (public.events, public.event_registrations, public.event_feedback)
// ---------------------------------------------------------------------------

//events link to users in a few ways (who made it, who signed up, who reviewed it)
//so the join has to say its the created_by one
const EVENT_COLUMNS = '*, creator:users!events_created_by_fkey(email)';

//our name -> column name, for every field that can be set
const EVENT_FIELDS = {
  title: 'title',
  description: 'description',
  category: 'category',
  societyId: 'society_id',
  host: 'host',
  location: 'location',
  startsAt: 'starts_at',
  endsAt: 'ends_at',
  capacity: 'capacity',
  signupDeadline: 'signup_deadline',
  imageUrl: 'image_url',
  status: 'status',
  cancelReason: 'cancel_reason',
};

//only the fields that were passed, so an edit doesnt wipe the others
function toEventRow(data) {
  const row = {};
  for (const [field, column] of Object.entries(EVENT_FIELDS)) {
    if (data[field] !== undefined) row[column] = data[field];
  }
  return row;
}

//the routes compare dates as text, so they all have to be in the toISOString() format
function eventFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    societyId: row.society_id,
    host: row.host,
    location: row.location,
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    capacity: row.capacity,
    signupDeadline: toIso(row.signup_deadline),
    imageUrl: row.image_url,
    status: row.status,
    cancelReason: row.cancel_reason,
    createdBy: row.creator?.email ?? null,
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
  };
}

const REGISTRATION_COLUMNS = '*, users(email)';

function registrationFromRow(row, email = row?.users?.email) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.event_id,
    email,
    status: row.status,
    remindedAt: toMs(row.reminded_at),
    createdAt: toMs(row.created_at),
  };
}

function feedbackFromRow(row, email = row.users?.email) {
  return { eventId: row.event_id, email, rating: row.rating, comment: row.comment, createdAt: toMs(row.created_at) };
}

//waitlisted -> registered, returns the ones that moved up (still in waitlist order)
async function moveOffWaitlist(list) {
  if (!list.length) return [];
  const { data, error } = await supabase
    .from('event_registrations')
    .update({ status: 'registered' })
    .in('id', list.map((r) => r.id))
    .eq('status', 'waitlisted') //they might have cancelled in the meantime
    .select('id');
  check(error, 'eventStore.moveOffWaitlist');
  const moved = new Set(data.map((row) => row.id));
  return list.filter((r) => moved.has(r.id)).map((r) => ({ ...r, status: 'registered' }));
}

const db = {
  // ---------- events ----------

  async createEvent(data) {
    const creator = data.createdBy ? await userStore.findUser(data.createdBy) : null;
    const { data: row, error } = await supabase
      .from('events')
      .insert({ ...toEventRow(data), created_by: creator?.id ?? null })
      .select(EVENT_COLUMNS)
      .single();
    check(error, 'eventStore.createEvent');
    return eventFromRow(row);
  },

  async findEvent(id) {
    const eventId = toId(id);
    if (!eventId) return undefined;
    const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).eq('id', eventId).maybeSingle();
    check(error, 'eventStore.findEvent');
    return eventFromRow(data);
  },

  async listEvents() {
    const { data, error } = await supabase.from('events').select(EVENT_COLUMNS).order('id');
    check(error, 'eventStore.listEvents');
    return data.map(eventFromRow);
  },

  async updateEvent(id, changes) {
    const eventId = toId(id);
    if (!eventId) return null;
    const { data, error } = await supabase
      .from('events')
      .update({ ...toEventRow(changes), updated_at: new Date().toISOString() })
      .eq('id', eventId)
      .select(EVENT_COLUMNS)
      .maybeSingle();
    check(error, 'eventStore.updateEvent');
    return eventFromRow(data) ?? null;
  },

  // ---------- registrations ----------

  async findRegistration(eventId, email) {
    const user = await userStore.findUser(email);
    if (!user) return undefined;
    const { data, error } = await supabase
      .from('event_registrations')
      .select('*')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle();
    check(error, 'eventStore.findRegistration');
    return registrationFromRow(data, email);
  },

  //oldest first, so the waitlist is in the right order
  async registrationsForEvent(eventId) {
    const { data, error } = await supabase
      .from('event_registrations')
      .select(REGISTRATION_COLUMNS)
      .eq('event_id', eventId)
      .order('created_at')
      .order('id');
    check(error, 'eventStore.registrationsForEvent');
    return data.map((row) => registrationFromRow(row));
  },

  async registrationsForUser(email) {
    const user = await userStore.findUser(email);
    if (!user) return [];
    const { data, error } = await supabase.from('event_registrations').select('*').eq('user_id', user.id).order('id');
    check(error, 'eventStore.registrationsForUser');
    return data.map((row) => registrationFromRow(row, email));
  },

  async allRegistrations() {
    const { data, error } = await supabase.from('event_registrations').select(REGISTRATION_COLUMNS).order('id');
    check(error, 'eventStore.allRegistrations');
    return data.map((row) => registrationFromRow(row));
  },

  //the sql function counts the spots and signs them up (or waitlists them) in one go
  //two people at the exact same moment could still both get the last spot, we decided thats ok
  async register(eventId, email) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error('eventStore.register: no account with that email');
    const { data, error } = await supabase.rpc('register_for_event', { p_event_id: eventId, p_user_id: user.id });
    check(error, 'eventStore.register');
    if (!data.length) throw new Error(`eventStore.register: no event ${eventId}`);
    return registrationFromRow(data[0], email);
  },

  async cancelRegistration(eventId, email) {
    const before = await db.findRegistration(eventId, email);
    if (!before || before.status === 'cancelled') return null;

    const { error } = await supabase.from('event_registrations').update({ status: 'cancelled' }).eq('id', before.id);
    check(error, 'eventStore.cancelRegistration');
    const registration = { ...before, status: 'cancelled' };

    //someone leaving the waitlist doesnt free a spot
    if (before.status !== 'registered') return { registration, promoted: null };

    const next = (await db.registrationsForEvent(eventId)).find((r) => r.status === 'waitlisted');
    const [promoted = null] = await moveOffWaitlist(next ? [next] : []);
    return { registration, promoted };
  },

  async fillFromWaitlist(eventId) {
    const event = await db.findEvent(eventId);
    const list = await db.registrationsForEvent(eventId);
    const taken = list.filter((r) => r.status === 'registered').length;
    const waiting = list.filter((r) => r.status === 'waitlisted');
    const free = event.capacity == null ? waiting.length : Math.max(0, event.capacity - taken);
    return moveOffWaitlist(waiting.slice(0, free));
  },

  async markReminded(registration) {
    const now = Date.now();
    const { error } = await supabase
      .from('event_registrations')
      .update({ reminded_at: new Date(now).toISOString() })
      .eq('id', registration.id);
    check(error, 'eventStore.markReminded');
    registration.remindedAt = now;
  },

  // ---------- feedback ----------

  //one review per person per event (the primary key), so upsert replaces the old one
  async saveFeedback(eventId, email, rating, comment) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error('eventStore.saveFeedback: no account with that email');
    const { data, error } = await supabase
      .from('event_feedback')
      .upsert({
        event_id: eventId,
        user_id: user.id,
        rating,
        comment: comment || '',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();
    check(error, 'eventStore.saveFeedback');
    return feedbackFromRow(data, email);
  },

  async feedbackForEvent(eventId) {
    const { data, error } = await supabase
      .from('event_feedback')
      .select('*, users(email)')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false });
    check(error, 'eventStore.feedbackForEvent');
    return data.map((row) => feedbackFromRow(row));
  },

  reset: noReset,
};

const memory = {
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

module.exports = supabase ? db : memory;
