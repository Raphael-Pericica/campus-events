//temp storage for societies and who follows them
//matches the societies and society_follows tables in supabase/schema.sql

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

module.exports = {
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
