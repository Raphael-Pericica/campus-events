//every role an account can have
//requireRole only lets you use names from this list so a typo like 'organizer' or the old 'employer'
//breaks when the server starts instead of quietly locking everyone out
//if you add a role here also add it to the role check on the users table in the database
const ROLES = Object.freeze(['student', 'organiser', 'admin']);

module.exports = { ROLES };
