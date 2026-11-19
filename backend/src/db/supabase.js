//one shared supabase client for the whole backend
//it uses the secret key, which skips row level security, so this file must
//only ever run on the server and the key must never reach the frontend

const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

//null when the .env values are missing (e.g. in the tests), so the stores can
//fall back to in-memory storage instead of crashing on startup
const supabase = url && secretKey
  ? createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false }, //we do our own sessions
    })
  : null;

module.exports = supabase;
