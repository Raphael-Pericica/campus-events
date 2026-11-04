//temp storage until we get mongodb

const userStore = require('./userStore'); //the accounts now live in userStore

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

//no users exist yet so everyone counts as having an account for now until we add mongodb
async function userExists(email) {
  return Boolean(await userStore.findUser(email));
}

//save the new hashed password later i will use mongodb to do this
async function updatePassword(email, passwordHash) {
  await userStore.setPasswordHash(email, passwordHash);
}

//get the hashed password only used for testing until login is built
async function getPasswordHash(email) {
  const user = await userStore.findUser(email);
  return user?.passwordHash;
}

module.exports = {
  useAttempt,
  saveResetCode,
  getResetCode,
  deleteResetCode,
  userExists,
  updatePassword,
  getPasswordHash,
};
