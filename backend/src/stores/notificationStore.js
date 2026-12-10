//in app notifications (the bell on the frontend)
//every notification is also emailed, this is so people see it without checking email
//uses the supabase notifications table when backend/.env has the keys,
//otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toMs, noReset } = require('../db/helpers');
const userStore = require('./userStore');

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

let notifications = []; //{ id, email, title, body, eventId, read, createdAt }
let nextId = 1;

async function addNotification(email, { title, body, eventId = null }) {
  const notification = { id: nextId++, email, title, body, eventId, read: false, createdAt: Date.now() };
  notifications.push(notification);
  return notification;
}

async function notificationsFor(email) {
  return notifications
    .filter((n) => n.email === email)
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
    .slice(0, 50);
}

async function markAllRead(email) {
  for (const n of notifications) {
    if (n.email === email) n.read = true;
  }
}

async function reset() {
  notifications = [];
  nextId = 1;
}

// ---------------------------------------------------------------------------
// supabase (public.notifications)
// ---------------------------------------------------------------------------

function fromRow(row, email) {
  return {
    id: row.id,
    email,
    title: row.title,
    body: row.body,
    eventId: row.event_id,
    read: row.read,
    createdAt: toMs(row.created_at),
  };
}

const db = {
  async addNotification(email, { title, body, eventId = null }) {
    const user = await userStore.findUser(email);
    if (!user) return null; //the account is gone, nobody to tell
    const { data, error } = await supabase
      .from('notifications')
      .insert({ user_id: user.id, title, body, event_id: eventId })
      .select()
      .single();
    check(error, 'notificationStore.addNotification');
    return fromRow(data, email);
  },

  async notificationsFor(email) {
    const user = await userStore.findUser(email);
    if (!user) return [];
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(50);
    check(error, 'notificationStore.notificationsFor');
    return data.map((row) => fromRow(row, email));
  },

  async markAllRead(email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false);
    check(error, 'notificationStore.markAllRead');
  },

  reset: noReset,
};

const memory = { addNotification, notificationsFor, markAllRead, reset };

module.exports = supabase ? db : memory;
