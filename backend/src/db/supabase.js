//one shared supabase client for the whole backend
//it uses the secret key, which skips row level security, so this file must
//only ever run on the server and the key must never reach the frontend

const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

//jest sets NODE_ENV=test, the tests must never write to the real database
//(app.js loads .env, so without this check the tests would get a real client)
const isTest = process.env.NODE_ENV === 'test';

//null in the tests or when the .env values are missing, so the stores
//fall back to in-memory storage instead of crashing on startup
const supabase = url && secretKey && !isTest
  ? createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false }, //we do our own sessions
    })
  : null;

module.exports = supabase;
