/*this is temp storage until we get a database, this entire
file will change. It is written in async for the future 
since database calls take time im aware memory is insant
which is what im using now just to test ill change it later.
*/

//make a table every code thats sent but not used
const pendingCodes = new Map();

//emails that have been verified
const verifiedEmails = new Set();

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

//when we have a databse this function will update the users table
async function markVerified(email) {
  verifiedEmails.add(email);
}

//check if this email is already verified gives true or false
async function isVerified(email) {
  return verifiedEmails.has(email);
}

//lets other files use these functions
module.exports = { saveCode, getCode, deleteCode, markVerified, isVerified };
