//temp storage for organiser applications (story 17)
//a student applies for their society, an admin approves or rejects it
//matches the organiser_applications table in supabase/schema.sql

let applications = []; //{ id, email, societyName, role, reason, status: pending|approved|rejected, reviewedBy, reviewNote, createdAt, reviewedAt }
let nextId = 1;

async function createApplication({ email, societyName, role, reason }) {
  const application = {
    id: nextId++,
    email,
    societyName,
    role,
    reason,
    status: 'pending',
    reviewedBy: null,
    reviewNote: null,
    createdAt: Date.now(),
    reviewedAt: null,
  };
  applications.push(application);
  return application;
}

async function findApplication(id) {
  return applications.find((a) => a.id === Number(id));
}

async function listApplications(status) {
  return applications
    .filter((a) => !status || a.status === status)
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function applicationsFor(email) {
  return applications.filter((a) => a.email === email).sort((a, b) => b.createdAt - a.createdAt);
}

//only changes it if its still pending, so two admins clicking at once cant both decide
async function review(id, { status, reviewedBy, reviewNote = null }) {
  const application = await findApplication(id);
  if (!application || application.status !== 'pending') return null;
  Object.assign(application, { status, reviewedBy, reviewNote, reviewedAt: Date.now() });
  return application;
}

async function reset() {
  applications = [];
  nextId = 1;
}

module.exports = { createApplication, findApplication, listApplications, applicationsFor, review, reset };
