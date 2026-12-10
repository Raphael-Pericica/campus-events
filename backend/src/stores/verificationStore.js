//email verification codes, and which emails are verified
//uses supabase when backend/.env has the keys (verification_codes + users.email_verified),
//otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toMs } = require('../db/helpers');
const userStore = require('./userStore');

const CODE_LIFETIME_MS = 10 * 60 * 1000; //codes last 10 minutes max

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

//make a table every code thats sent but not used
const pendingCodes = new Map();

//emails that have been verified
const verifiedEmails = new Set();

//counts code guesses
//Use up one attempt in a single step so two requests cant both get through
//the no await between the check and the update so both reqs cant get through
async function useAttempt(email, max) {
  const record = pendingCodes.get(email);
  
  if(!record || record.attempts >= max)
  {
    return null;
  }

  record.attempts += 1;
  return record;
}

//save a code for this email, replaces the old one if there is one
async function saveCode(email, record) {
  pendingCodes.set(email, record);
}

//get the saved code for this email, gives undefined if there isnt one
async function getCode(email) {
  return pendingCodes.get(email);
}

//remove the code so it cant be used again
async function deleteCode(email) {
  pendingCodes.delete(email);
}

//this email is verified now
async function markVerified(email) {
  verifiedEmails.add(email);
}

//check if this email is already verified gives true or false
async function isVerified(email) {
  return verifiedEmails.has(email);
}

// ---------------------------------------------------------------------------
// supabase (public.verification_codes and users.email_verified)
// ---------------------------------------------------------------------------

//theres no last_sent_at column, but a code always lasts CODE_LIFETIME_MS
//so when it was sent can be worked out from when it expires
function fromRow(row) {
  if (!row) return undefined;
  const expiresAt = toMs(row.expires_at);
  return { codeHash: row.code_hash, expiresAt, attempts: row.attempts, lastSentAt: expiresAt - CODE_LIFETIME_MS };
}

const db = {
  //the +1 happens inside one sql statement so two requests cant both get through
  async useAttempt(email, max) {
    const user = await userStore.findUser(email);
    if (!user) return null;
    const { data, error } = await supabase.rpc('use_verification_attempt', { p_user_id: user.id, p_max: max });
    check(error, 'verificationStore.useAttempt');
    return fromRow(data[0]) ?? null;
  },

  //one code per user, so upsert replaces the old one
  async saveCode(email, record) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error('verificationStore.saveCode: no account with that email');
    const { error } = await supabase.from('verification_codes').upsert({
      user_id: user.id,
      code_hash: record.codeHash,
      expires_at: new Date(record.expiresAt).toISOString(),
      attempts: record.attempts,
    });
    check(error, 'verificationStore.saveCode');
  },

  async getCode(email) {
    const user = await userStore.findUser(email);
    if (!user) return undefined;
    const { data, error } = await supabase.from('verification_codes').select('*').eq('user_id', user.id).maybeSingle();
    check(error, 'verificationStore.getCode');
    return fromRow(data);
  },

  async deleteCode(email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase.from('verification_codes').delete().eq('user_id', user.id);
    check(error, 'verificationStore.deleteCode');
  },

  async markVerified(email) {
    const { error } = await supabase.from('users').update({ email_verified: true }).eq('email', email);
    check(error, 'verificationStore.markVerified');
  },

  async isVerified(email) {
    const { data, error } = await supabase.from('users').select('email_verified').eq('email', email).maybeSingle();
    check(error, 'verificationStore.isVerified');
    return Boolean(data?.email_verified);
  },
};

const memory = { useAttempt, saveCode, getCode, deleteCode, markVerified, isVerified };

//lets other files use these functions
module.exports = { CODE_LIFETIME_MS, ...(supabase ? db : memory) };
