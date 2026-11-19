//small helpers for showing event times the same way everywhere (emails, notifications)

//"Thursday 26 November 2026 at 18:00" in Irish time, whatever timezone the server is in
function formatWhen(iso) {
  return new Date(iso).toLocaleString('en-IE', {
    timeZone: 'Europe/Dublin',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

module.exports = { formatWhen };
