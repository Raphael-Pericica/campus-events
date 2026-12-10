//small things every supabase store needs

//supabase returns errors instead of throwing, turn them into real errors
//so a broken connection shows up instead of looking like "nothing found"
function check(error, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

//ids come from the url as text. gives a number, or null if it cant be a real id,
//so /api/events/abc is a 404 instead of a database error
function toId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

//the database gives dates back as text like 2026-12-10T12:00:00+00:00
//toMs -> a number like Date.now(), toIso -> the same format as date.toISOString()
function toMs(value) {
  return value ? new Date(value).getTime() : null;
}

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
}

//reset() empties a store between tests, it must never empty the real database
async function noReset() {
  throw new Error('reset() is only for the in memory stores used by the tests');
}

module.exports = { check, toId, toMs, toIso, noReset };
