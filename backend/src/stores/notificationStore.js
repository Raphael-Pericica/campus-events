//in app notifications (the bell on the frontend)
//every notification is also emailed, this is so people see it without checking email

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

module.exports = { addNotification, notificationsFor, markAllRead, reset };
