//temp storage
const { ROLES } = require('../roles');
//email -> { email, passwordHash, role, createdAt }
const users = new Map();

//creates a new account returns the user, or null if the email is already taken
async function createUser({ email, passwordHash, role = 'student' }) {
  //dont save an account with a role that doesnt exist (like a typo) since it would never match anything
  if (!ROLES.includes(role)) {
    throw new Error(`Unknown role: ${role}. Valid roles: ${ROLES.join(', ')}`);
  }
  if (users.has(email)) return null;

  const user = { email, passwordHash, role, createdAt: Date.now() };
  users.set(email, user);
  return user;
}

//finds an account by email gives undefined if there isnt one
async function findUser(email) {
  return users.get(email);
}

//replaces the password hash for an existing account (used by password reset)
//returns false if theres no account with that email
async function setPasswordHash(email, passwordHash) {
  const user = users.get(email);
  if (!user) return false;

  user.passwordHash = passwordHash;
  return true;
}

module.exports = { createUser, findUser, setPasswordHash };
