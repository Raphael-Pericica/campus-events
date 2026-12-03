//how someone becomes an organiser (option A from the 19 Nov pre-read): they apply,
//an admin approves or rejects (story 17)
//
//   POST /api/organiser-applications              apply                   (verified student)
//   GET  /api/organiser-applications/mine         my applications         (logged in)
//   GET  /api/organiser-applications?status=...   all applications        (admin)
//   POST /api/organiser-applications/:id/approve  makes them an organiser and links the society (admin)
//   POST /api/organiser-applications/:id/reject   with an optional note   (admin)

const express = require('express');
const applicationStore = require('../stores/applicationStore');
const societyStore = require('../stores/societyStore');
const userStore = require('../stores/userStore');
const notify = require('../utils/notify');
const { requireAuth, requireVerified } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();
const adminOnly = [requireAuth, requireRole('admin')];

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

router.post('/', requireAuth, requireVerified, async (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(400).json({ error: `You're already an ${req.user.role}` });
  }

  const societyName = text(req.body?.societyName, 100);
  const role = text(req.body?.role, 100);
  const reason = text(req.body?.reason, 1000);
  if (!societyName || !role) {
    return res.status(400).json({ error: 'Society name and your committee role are required' });
  }

  const pending = (await applicationStore.applicationsFor(req.user.email)).find((a) => a.status === 'pending');
  if (pending) return res.status(409).json({ error: 'You already have an application waiting for review' });

  const application = await applicationStore.createApplication({
    email: req.user.email,
    societyName,
    role,
    reason,
  });

  const admins = (await userStore.listUsers()).filter((u) => u.role === 'admin').map((u) => u.email);
  await notify(admins, {
    title: 'New organiser application',
    body: `${req.user.email} applied to organise events for ${societyName} (${role}).`,
  });

  res.status(201).json(application);
});

router.get('/mine', requireAuth, async (req, res) => {
  res.json(await applicationStore.applicationsFor(req.user.email));
});

router.get('/', adminOnly, async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null;
  res.json(await applicationStore.listApplications(status));
});

router.post('/:id/approve', adminOnly, async (req, res) => {
  const application = await applicationStore.findApplication(req.params.id);
  if (!application) return res.status(404).json({ error: 'Application not found' });
  if (application.status !== 'pending') return res.status(409).json({ error: 'This application was already reviewed' });

  //the society is created the first time someone from it is approved
  let society = await societyStore.findSocietyByName(application.societyName);
  if (!society) society = await societyStore.createSociety({ name: application.societyName });

  const reviewed = await applicationStore.review(application.id, { status: 'approved', reviewedBy: req.user.email });
  await userStore.setRole(application.email, 'organiser');
  await userStore.setSociety(application.email, society.id);

  await notify([application.email], {
    title: 'You are now an organiser',
    body: `Your application for ${society.name} was approved. You can now create events from your profile page.`,
  });

  res.json(reviewed);
});

router.post('/:id/reject', adminOnly, async (req, res) => {
  const note = text(req.body?.note, 500) || null;
  const application = await applicationStore.findApplication(req.params.id);
  if (!application) return res.status(404).json({ error: 'Application not found' });

  const reviewed = await applicationStore.review(application.id, {
    status: 'rejected',
    reviewedBy: req.user.email,
    reviewNote: note,
  });
  if (!reviewed) return res.status(409).json({ error: 'This application was already reviewed' });

  await notify([application.email], {
    title: 'Organiser application not approved',
    body: `Your application for ${application.societyName} wasn't approved.${note ? `\nNote from the admin: ${note}` : ''}`,
  });

  res.json(reviewed);
});

module.exports = router;
