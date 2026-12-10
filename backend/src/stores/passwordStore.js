//password reset codes
//uses the supabase password_reset_codes table when backend/.env has the keys,
//otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toMs } = require('../db/helpers');
const userStore = require('./userStore'); //the accounts live in userStore

const CODE_LIFETIME_MS = 15 * 60 * 1000; //reset codes last 15 minutes

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

const resetCodes = new Map();

//counts code guesses
//Use up one attempt in a single step so two requests cant both get through
//the no await between the check and the update so both reqs cant get through
async function useAttempt(email, max) {
  const record = resetCodes.get(email);

  if(!record || record.attempts >= max)
  {
    return null;
  }

  record.attempts += 1;
  return record;
}

//save a reset code for this email replaces the old one if there is one
async function saveResetCode(email, record) {
  resetCodes.set(email, record);
}

//get the reset code for this email gives undefined if there isnt one
async function getResetCode(email) {
  return resetCodes.get(email);
}

//remove the code so it cant be used again
async function deleteResetCode(email) {
  resetCodes.delete(email);
}

// ---------------------------------------------------------------------------
// supabase (public.password_reset_codes)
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
    const { data, error } = await supabase.rpc('use_reset_attempt', { p_user_id: user.id, p_max: max });
    check(error, 'passwordStore.useAttempt');
    return fromRow(data[0]) ?? null;
  },

  //one code per user, so upsert replaces the old one
  async saveResetCode(email, record) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error('passwordStore.saveResetCode: no account with that email');
    const { error } = await supabase.from('password_reset_codes').upsert({
      user_id: user.id,
      code_hash: record.codeHash,
      expires_at: new Date(record.expiresAt).toISOString(),
      attempts: record.attempts,
    });
    check(error, 'passwordStore.saveResetCode');
  },

  async getResetCode(email) {
    const user = await userStore.findUser(email);
    if (!user) return undefined;
    const { data, error } = await supabase.from('password_reset_codes').select('*').eq('user_id', user.id).maybeSingle();
    check(error, 'passwordStore.getResetCode');
    return fromRow(data);
  },

  async deleteResetCode(email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase.from('password_reset_codes').delete().eq('user_id', user.id);
    check(error, 'passwordStore.deleteResetCode');
  },
};

// ---------------------------------------------------------------------------
// the account itself, userStore already picks supabase or memory
// ---------------------------------------------------------------------------

//true if this email has an account
async function userExists(email) {
  return Boolean(await userStore.findUser(email));
}

//save the new hashed password
async function updatePassword(email, passwordHash) {
  await userStore.setPasswordHash(email, passwordHash);
}

//get the hashed password, only the tests use this
async function getPasswordHash(email) {
  const user = await userStore.findUser(email);
  return user?.passwordHash;
}

const memory = { useAttempt, saveResetCode, getResetCode, deleteResetCode };

module.exports = {
  CODE_LIFETIME_MS,
  ...(supabase ? db : memory),
  userExists,
  updatePassword,
  getPasswordHash,
};
