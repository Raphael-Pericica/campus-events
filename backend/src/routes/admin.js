//admin only: see every account, change roles, see how the app is being used
//
//   GET   /api/admin/stats
//   GET   /api/admin/users
//   PATCH /api/admin/users/:email/role   { role }

const express = require('express');
const userStore = require('../stores/userStore');
const eventStore = require('../stores/eventStore');
const applicationStore = require('../stores/applicationStore');
const societyStore = require('../stores/societyStore');
const verificationStore = require('../stores/verificationStore');
const { requireAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/stats', async (req, res) => {
  const users = await userStore.listUsers();
  const events = await eventStore.listEvents();
  const regs = (await eventStore.allRegistrations()).filter((r) => r.status === 'registered');
  const now = new Date().toISOString();

  res.json({
    users: users.length,
    students: users.filter((u) => u.role === 'student').length,
    organisers: users.filter((u) => u.role === 'organiser').length,
    admins: users.filter((u) => u.role === 'admin').length,
    societies: (await societyStore.listSocieties()).length,
    upcomingEvents: events.filter((e) => e.status === 'scheduled' && e.endsAt >= now).length,
    registrations: regs.length,
    pendingApplications: (await applicationStore.listApplications('pending')).length,
  });
});

router.get('/users', async (req, res) => {
  const users = await userStore.listUsers();
  const out = [];
  for (const u of users) {
    out.push({
      email: u.email,
      name: u.name || null,
      role: u.role,
      verified: await verificationStore.isVerified(u.email),
      createdAt: new Date(u.createdAt).toISOString(),
    });
  }
  res.json(out);
});

router.patch('/users/:email/role', async (req, res) => {
  const email = String(req.params.email || '').toLowerCase();
  const role = req.body?.role;

  if (!userStore.ROLES.includes(role)) {
    return res.status(400).json({ error: `Role must be one of: ${userStore.ROLES.join(', ')}` });
  }
  if (email === req.user.email) {
    return res.status(400).json({ error: "You can't change your own role" });
  }

  const user = await userStore.setRole(email, role);
  if (!user) return res.status(404).json({ error: 'User not found' });

  //no need to log them out, requireAuth reads the role fresh on every request
  res.json({ email: user.email, role: user.role });
});

module.exports = router;
