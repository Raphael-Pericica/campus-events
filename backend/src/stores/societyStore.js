//societies and who follows them
//uses the supabase societies and society_follows tables when backend/.env has the keys,
//otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toId, toMs, noReset } = require('../db/helpers');
const userStore = require('./userStore');

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

let societies = []; //{ id, name, description, category, contactEmail, instagram, createdAt }
let follows = [];   //{ societyId, email }
let nextId = 1;

async function createSociety({ name, description = '', category = 'Social', contactEmail = null, instagram = null }) {
  const society = { id: nextId++, name, description, category, contactEmail, instagram, createdAt: Date.now() };
  societies.push(society);
  return society;
}

async function findSociety(id) {
  return societies.find((s) => s.id === Number(id));
}

//case insensitive so "cs society" and "CS Society" are the same one
async function findSocietyByName(name) {
  const wanted = String(name || '').trim().toLowerCase();
  return societies.find((s) => s.name.toLowerCase() === wanted);
}

async function listSocieties() {
  return [...societies].sort((a, b) => a.name.localeCompare(b.name));
}

async function follow(societyId, email) {
  if (!follows.some((f) => f.societyId === Number(societyId) && f.email === email)) {
    follows.push({ societyId: Number(societyId), email });
  }
}

async function unfollow(societyId, email) {
  follows = follows.filter((f) => !(f.societyId === Number(societyId) && f.email === email));
}

async function followersOf(societyId) {
  return follows.filter((f) => f.societyId === Number(societyId)).map((f) => f.email);
}

async function followedBy(email) {
  return follows.filter((f) => f.email === email).map((f) => f.societyId);
}

async function reset() {
  societies = [];
  follows = [];
  nextId = 1;
}

// ---------------------------------------------------------------------------
// supabase (public.societies and public.society_follows)
// ---------------------------------------------------------------------------

//a societies row -> the same shape the in memory version gives back
function fromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    contactEmail: row.contact_email,
    instagram: row.instagram,
    createdAt: toMs(row.created_at),
  };
}

const db = {
  async createSociety({ name, description = '', category = 'Social', contactEmail = null, instagram = null }) {
    const { data, error } = await supabase
      .from('societies')
      .insert({ name, description, category, contact_email: contactEmail, instagram })
      .select()
      .single();
    check(error, 'societyStore.createSociety');
    return fromRow(data);
  },

  async findSociety(id) {
    const societyId = toId(id);
    if (!societyId) return undefined;
    const { data, error } = await supabase.from('societies').select('*').eq('id', societyId).maybeSingle();
    check(error, 'societyStore.findSociety');
    return fromRow(data);
  },

  //case insensitive, compared here so a name with % or _ in it isnt treated as a wildcard
  async findSocietyByName(name) {
    const wanted = String(name || '').trim().toLowerCase();
    return (await db.listSocieties()).find((s) => s.name.toLowerCase() === wanted);
  },

  async listSocieties() {
    const { data, error } = await supabase.from('societies').select('*');
    check(error, 'societyStore.listSocieties');
    return data.map(fromRow).sort((a, b) => a.name.localeCompare(b.name));
  },

  //following twice changes nothing
  async follow(societyId, email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase
      .from('society_follows')
      .upsert({ society_id: societyId, user_id: user.id }, { ignoreDuplicates: true });
    check(error, 'societyStore.follow');
  },

  async unfollow(societyId, email) {
    const user = await userStore.findUser(email);
    if (!user) return;
    const { error } = await supabase
      .from('society_follows')
      .delete()
      .eq('society_id', societyId)
      .eq('user_id', user.id);
    check(error, 'societyStore.unfollow');
  },

  async followersOf(societyId) {
    const { data, error } = await supabase.from('society_follows').select('users(email)').eq('society_id', societyId);
    check(error, 'societyStore.followersOf');
    return data.map((row) => row.users.email);
  },

  async followedBy(email) {
    const user = await userStore.findUser(email);
    if (!user) return [];
    const { data, error } = await supabase.from('society_follows').select('society_id').eq('user_id', user.id);
    check(error, 'societyStore.followedBy');
    return data.map((row) => row.society_id);
  },

  reset: noReset,
};

const memory = {
  createSociety,
  findSociety,
  findSocietyByName,
  listSocieties,
  follow,
  unfollow,
  followersOf,
  followedBy,
  reset,
};

module.exports = supabase ? db : memory;
