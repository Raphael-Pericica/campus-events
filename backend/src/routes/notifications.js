//   GET  /api/notifications        my latest notifications + how many are unread
//   POST /api/notifications/read   mark them all as read

const express = require('express');
const notificationStore = require('../stores/notificationStore');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const list = await notificationStore.notificationsFor(req.user.email);
  res.json({
    unread: list.filter((n) => !n.read).length,
    notifications: list.map((n) => ({ ...n, createdAt: new Date(n.createdAt).toISOString() })),
  });
});

router.post('/read', async (req, res) => {
  await notificationStore.markAllRead(req.user.email);
  res.json({ message: 'ok' });
});

module.exports = router;
