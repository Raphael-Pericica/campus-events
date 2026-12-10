//organiser applications (story 17)
//a student applies for their society, an admin approves or rejects it
//uses the supabase organiser_applications table when backend/.env has the keys,
//otherwise (tests, or no .env) keeps them in memory like before
const supabase = require('../db/supabase');
const { check, toId, toMs, noReset } = require('../db/helpers');
const userStore = require('./userStore');

// ---------------------------------------------------------------------------
// in memory
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// supabase (public.organiser_applications)
// ---------------------------------------------------------------------------

//two columns link to users (who applied, who reviewed it) so each join has to say which one
const COLUMNS =
  '*, applicant:users!organiser_applications_user_id_fkey(email), reviewer:users!organiser_applications_reviewed_by_fkey(email)';

function fromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    email: row.applicant.email,
    societyName: row.society_name,
    role: row.role,
    reason: row.reason,
    status: row.status,
    reviewedBy: row.reviewer?.email ?? null,
    reviewNote: row.review_note,
    createdAt: toMs(row.created_at),
    reviewedAt: toMs(row.reviewed_at),
  };
}

const db = {
  async createApplication({ email, societyName, role, reason }) {
    const user = await userStore.findUser(email);
    if (!user) throw new Error('applicationStore.createApplication: no account with that email');
    const { data, error } = await supabase
      .from('organiser_applications')
      .insert({ user_id: user.id, society_name: societyName, role, reason: reason || '' })
      .select(COLUMNS)
      .single();
    check(error, 'applicationStore.createApplication');
    return fromRow(data);
  },

  async findApplication(id) {
    const applicationId = toId(id);
    if (!applicationId) return undefined;
    const { data, error } = await supabase
      .from('organiser_applications')
      .select(COLUMNS)
      .eq('id', applicationId)
      .maybeSingle();
    check(error, 'applicationStore.findApplication');
    return fromRow(data);
  },

  async listApplications(status) {
    let query = supabase.from('organiser_applications').select(COLUMNS).order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    check(error, 'applicationStore.listApplications');
    return data.map(fromRow);
  },

  async applicationsFor(email) {
    const user = await userStore.findUser(email);
    if (!user) return [];
    const { data, error } = await supabase
      .from('organiser_applications')
      .select(COLUMNS)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    check(error, 'applicationStore.applicationsFor');
    return data.map(fromRow);
  },

  //only changes it if its still pending, so two admins clicking at once cant both decide
  async review(id, { status, reviewedBy, reviewNote = null }) {
    const applicationId = toId(id);
    if (!applicationId) return null;
    const admin = await userStore.findUser(reviewedBy);
    const { data, error } = await supabase
      .from('organiser_applications')
      .update({
        status,
        reviewed_by: admin?.id ?? null,
        review_note: reviewNote,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', applicationId)
      .eq('status', 'pending')
      .select(COLUMNS)
      .maybeSingle();
    check(error, 'applicationStore.review');
    return fromRow(data) ?? null;
  },

  reset: noReset,
};

const memory = { createApplication, findApplication, listApplications, applicationsFor, review, reset };

module.exports = supabase ? db : memory;
