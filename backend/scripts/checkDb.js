//quick check that the .env values work and the tables exist
//run it with npm run db:check

require('dotenv').config();
const supabase = require('../src/db/supabase');

const TABLES = [
  'users', 'sessions', 'verification_codes', 'password_reset_codes', 'opportunities',
  'societies', 'events', 'event_registrations', 'event_feedback', 'society_follows',
  'organiser_applications', 'notifications',
];

async function main() {
  if (!supabase) {
    console.error('SUPABASE_URL or SUPABASE_SECRET_KEY is missing from backend/.env');
    process.exit(1);
  }

  let ok = true;
  for (const table of TABLES) {
    //a real select, a head-only request hides the "table not found" error
    const { error } = await supabase.from(table).select('*').limit(1);
    if (error) {
      ok = false;
      console.log(`x ${table}: ${error.message || error.code}`);
    } else {
      console.log(`ok ${table}`);
    }
  }

  if (!ok) {
    console.log('\nsome tables are missing, run supabase/schema.sql in the supabase SQL editor');
    process.exit(1);
  }
  console.log('\nconnected to supabase');
}

main().catch((err) => {
  console.error('could not reach supabase:', err.message);
  process.exit(1);
});
