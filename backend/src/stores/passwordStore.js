//temp storage until we get mongodb

const resetCodes = new Map();

const passwords = new Map();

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

//no users exist yet so everyone counts as having an account for now until we add mongodb
async function userExists(email) {
  return true;
}

//save the new hashed password later i will use mongodb to do this
async function updatePassword(email, passwordHash) {
  passwords.set(email, passwordHash);
}

//get the hashed password only used for testing until login is built
async function getPasswordHash(email) {
  return passwords.get(email);
}

module.exports = {
  saveResetCode,
  getResetCode,
  deleteResetCode,
  userExists,
  updatePassword,
  getPasswordHash,
};
