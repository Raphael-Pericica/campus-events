//accounts
//uses the supabase users table when backend/.env has the supabase keys,
//otherwise (tests, or no .env) keeps them in memory like before
//every function is async either way, so the routes dont care which one is used
const supabase = require('../db/supabase');
const { check, toMs } = require('../db/helpers');
const { ROLES } = require('../roles');

//dont save an account with a role that doesnt exist (like a typo) since it would never match anything
function checkRole(role) {
  if (!ROLES.includes(role)) {
    throw new Error(`Unknown role: ${role}. Valid roles: ${ROLES.join(', ')}`);
  }
}

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

//email -> { email, passwordHash, role, name, societyId, createdAt }
const users = new Map();

const memory = {
  //creates a new account returns the user, or null if the email is already taken
  async createUser({ email, passwordHash, role = 'student', name = null }) {
    checkRole(role);
    if (users.has(email)) return null;

    const user = { email, passwordHash, role, name, createdAt: Date.now() };
    users.set(email, user);
    return user;
  },

  //finds an account by email gives undefined if there isnt one
  async findUser(email) {
    return users.get(email);
  },

  //replaces the password hash for an existing account (used by password reset)
  //returns false if theres no account with that email
  async setPasswordHash(email, passwordHash) {
    const user = users.get(email);
    if (!user) return false;

    user.passwordHash = passwordHash;
    return true;
  },

  //every account, newest first (admin page)
  async listUsers() {
    return [...users.values()].sort((a, b) => b.createdAt - a.createdAt);
  },

  //changes someones role (admin, or approving an organiser application)
  //returns the user, or null if theres no account or the role isnt allowed
  async setRole(email, role) {
    const user = users.get(email);
    if (!user || !ROLES.includes(role)) return null;

    user.role = role;
    return user;
  },

  //links an organiser to the society they run (set when an admin approves them)
  async setSociety(email, societyId) {
    const user = users.get(email);
    if (!user) return null;

    user.societyId = societyId;
    return user;
  },
};

// ---------------------------------------------------------------------------
// supabase (public.users)
// ---------------------------------------------------------------------------

//a users row -> the same shape the in memory version gives back
//id is the uuid the other tables link to, the routes still use email
function fromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    name: row.full_name ?? null,
    societyId: row.society_id ?? undefined,
    createdAt: toMs(row.created_at),
  };
}

const UNIQUE_VIOLATION = '23505'; //postgres code when the email is already taken

const db = {
  async createUser({ email, passwordHash, role = 'student', name = null }) {
    checkRole(role);
    const { data, error } = await supabase
      .from('users')
      .insert({ email, password_hash: passwordHash, role, full_name: name })
      .select()
      .single();
    if (error && error.code === UNIQUE_VIOLATION) return null;
    check(error, 'userStore.createUser');
    return fromRow(data);
  },

  async findUser(email) {
    const { data, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
    check(error, 'userStore.findUser');
    return fromRow(data);
  },

  async setPasswordHash(email, passwordHash) {
    const { data, error } = await supabase
      .from('users')
      .update({ password_hash: passwordHash })
      .eq('email', email)
      .select('id');
    check(error, 'userStore.setPasswordHash');
    return data.length > 0;
  },

  async listUsers() {
    const { data, error } = await supabase.from('users').select('*').order('created_at', { ascending: false });
    check(error, 'userStore.listUsers');
    return data.map(fromRow);
  },

  async setRole(email, role) {
    if (!ROLES.includes(role)) return null;
    const { data, error } = await supabase.from('users').update({ role }).eq('email', email).select().maybeSingle();
    check(error, 'userStore.setRole');
    return fromRow(data) ?? null;
  },

  async setSociety(email, societyId) {
    const { data, error } = await supabase
      .from('users')
      .update({ society_id: societyId })
      .eq('email', email)
      .select()
      .maybeSingle();
    check(error, 'userStore.setSociety');
    return fromRow(data) ?? null;
  },
};

module.exports = { ROLES, ...(supabase ? db : memory) };
