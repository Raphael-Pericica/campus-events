//"get reminded": everyone registered gets one reminder in the 24 hours before the event
//server.js runs this every few minutes, the tests call it directly with a fake "now"

const eventStore = require('../stores/eventStore');
const notify = require('./notify');
const { formatWhen } = require('./eventFormat');

const REMIND_BEFORE_MS = 24 * 60 * 60 * 1000;

async function sendDueReminders(now = Date.now()) {
  let sent = 0;
  for (const event of await eventStore.listEvents()) {
    const starts = new Date(event.startsAt).getTime();
    if (event.status !== 'scheduled' || starts <= now || starts - now > REMIND_BEFORE_MS) continue;

    for (const r of await eventStore.registrationsForEvent(event.id)) {
      if (r.status !== 'registered' || r.remindedAt) continue;
      await eventStore.markReminded(r);
      await notify([r.email], {
        title: `Reminder: ${event.title}`,
        body: `${formatWhen(event.startsAt)} at ${event.location}.\nYour QR pass is in My Events.`,
        eventId: event.id,
      });
      sent++;
    }
  }
  return sent;
}

module.exports = { sendDueReminders, REMIND_BEFORE_MS };
