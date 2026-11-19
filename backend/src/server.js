//starts server
const app = require('./app');
const { sendDueReminders } = require('./utils/reminders');

//listen on the port the host gives us or 3000 locally
const PORT = process.env.PORT || 3000;

const REMINDER_CHECK_MS = 5 * 60 * 1000; //look for events starting in the next 24 hours every 5 minutes

async function start() {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const runReminders = () =>
    sendDueReminders().catch((err) => console.error('reminder check failed:', err));
  runReminders();
  setInterval(runReminders, REMINDER_CHECK_MS).unref();
}

start();
