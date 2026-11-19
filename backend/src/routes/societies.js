//society pages (story 9) and following societies (story 8)
//
//   GET    /api/societies              every society, with follower + upcoming event counts
//   GET    /api/societies/:id          one society and its upcoming events
//   POST   /api/societies              create one                    (admin)
//   POST   /api/societies/:id/follow   follow, get told about new events   (logged in)
//   DELETE /api/societies/:id/follow   unfollow                            (logged in)

const express = require('express');
const societyStore = require('../stores/societyStore');
const eventStore = require('../stores/eventStore');
const { requireAuth, optionalAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();

async function present(society, user) {
  const followers = await societyStore.followersOf(society.id);
  const now = new Date().toISOString();
  const upcoming = (await eventStore.listEvents()).filter(
    (e) => e.societyId === society.id && e.status === 'scheduled' && e.endsAt >= now,
  );
  return {
    ...society,
    followerCount: followers.length,
    upcomingEventCount: upcoming.length,
    following: Boolean(user) && followers.includes(user.email),
  };
}

async function loadSociety(req, res, next) {
  const society = await societyStore.findSociety(req.params.id);
  if (!society) return res.status(404).json({ error: 'Society not found' });
  req.society = society;
  next();
}

router.get('/', optionalAuth, async (req, res) => {
  const list = await societyStore.listSocieties();
  res.json(await Promise.all(list.map((s) => present(s, req.user))));
});

router.get('/:id', optionalAuth, loadSociety, async (req, res) => {
  res.json(await present(req.society, req.user));
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (await societyStore.findSocietyByName(name)) {
    return res.status(409).json({ error: 'A society with this name already exists' });
  }
  const society = await societyStore.createSociety({
    name,
    description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
    category: typeof req.body?.category === 'string' ? req.body.category : 'Social',
  });
  res.status(201).json(await present(society, req.user));
});

router.post('/:id/follow', requireAuth, loadSociety, async (req, res) => {
  await societyStore.follow(req.society.id, req.user.email);
  res.json(await present(req.society, req.user));
});

router.delete('/:id/follow', requireAuth, loadSociety, async (req, res) => {
  await societyStore.unfollow(req.society.id, req.user.email);
  res.json(await present(req.society, req.user));
});

module.exports = router;
