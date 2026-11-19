const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const userStore = require('../src/stores/userStore');
const verificationStore = require('../src/stores/verificationStore');
const eventStore = require('../src/stores/eventStore');
const societyStore = require('../src/stores/societyStore');
const notificationStore = require('../src/stores/notificationStore');
const { sendDueReminders } = require('../src/utils/reminders');

const PASSWORD = 'correct-horse-battery';
let accountNumber = 0;

//silence the "email not really sent" logs from notify
beforeAll(() => jest.spyOn(console, 'log').mockImplementation(() => {}));
afterAll(() => console.log.mockRestore());

//makes a verified account with this role, logs it in and returns { agent, email }
async function loginAs(role, { verified = true, societyId } = {}) {
  const email = `ev-${role}${++accountNumber}@mumail.ie`;
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  await userStore.createUser({ email, passwordHash, role });
  if (verified) await verificationStore.markVerified(email);
  if (societyId) await userStore.setSociety(email, societyId);

  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return { agent, email };
}

const inDays = (days, hour = 18) => {
  const d = new Date(Date.now() + days * 86400000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

function eventBody(overrides = {}) {
  return {
    title: 'Test Talk',
    description: 'A talk',
    category: 'Academic',
    location: 'Eolas 1.1',
    startsAt: inDays(3),
    endsAt: inDays(3, 20),
    capacity: 2,
    ...overrides,
  };
}

let organiser;
beforeEach(async () => {
  await eventStore.reset();
  await societyStore.reset();
  await notificationStore.reset();
  organiser = await loginAs('organiser');
});

describe('creating events', () => {
  test('an organiser can create an event', async () => {
    const res = await organiser.agent.post('/api/events').send(eventBody());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ title: 'Test Talk', status: 'scheduled', spotsLeft: 2, canManage: true });
  });

  test('students get 403 and logged out users get 401', async () => {
    const student = await loginAs('student');
    expect((await student.agent.post('/api/events').send(eventBody())).status).toBe(403);
    expect((await request(app).post('/api/events').send(eventBody())).status).toBe(401);
  });

  test.each([
    [{ title: '' }, 'Title is required'],
    [{ category: 'Gaming' }, 'Category must be one of'],
    [{ location: '  ' }, 'Location is required'],
    [{ startsAt: 'not a date' }, 'Start time is required'],
    [{ endsAt: inDays(3, 10) }, 'end after it starts'],
    [{ startsAt: inDays(-1), endsAt: inDays(-1, 20) }, 'cannot start in the past'],
    [{ capacity: 0 }, 'Capacity must be'],
    [{ capacity: 2.5 }, 'Capacity must be'],
    [{ signupDeadline: inDays(4) }, 'deadline has to be before'],
    [{ imageUrl: 'javascript:alert(1)' }, 'Image must be'],
  ])('rejects bad input %j', async (overrides, message) => {
    const res = await organiser.agent.post('/api/events').send(eventBody(overrides));
    expect(res.status).toBe(400);
    expect(res.body.error).toContain(message);
  });

  test('organisers can only post for their own society, admins for any', async () => {
    const mine = await societyStore.createSociety({ name: 'Mine' });
    const other = await societyStore.createSociety({ name: 'Other' });
    const linked = await loginAs('organiser', { societyId: mine.id });
    const admin = await loginAs('admin');

    expect((await linked.agent.post('/api/events').send(eventBody({ societyId: mine.id }))).status).toBe(201);
    const res = await linked.agent.post('/api/events').send(eventBody({ societyId: other.id }));
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('your own society');
    expect((await admin.agent.post('/api/events').send(eventBody({ societyId: other.id }))).status).toBe(201);
  });

  test('followers of the society get a notification', async () => {
    const society = await societyStore.createSociety({ name: 'CompSoc' });
    const fan = await loginAs('student');
    await fan.agent.post(`/api/societies/${society.id}/follow`).expect(200);
    const linked = await loginAs('organiser', { societyId: society.id });

    await linked.agent.post('/api/events').send(eventBody({ societyId: society.id })).expect(201);
    const res = await fan.agent.get('/api/notifications');
    expect(res.body.unread).toBe(1);
    expect(res.body.notifications[0].title).toContain('New event from CompSoc');
  });
});

describe('listing and viewing', () => {
  test('lists upcoming events in date order and filters them', async () => {
    await organiser.agent.post('/api/events').send(eventBody({ title: 'Later', startsAt: inDays(5), endsAt: inDays(5, 20) }));
    await organiser.agent.post('/api/events').send(eventBody({ title: 'Sooner', category: 'Sports' }));

    const all = await request(app).get('/api/events');
    expect(all.body.map((e) => e.title)).toEqual(['Sooner', 'Later']);

    expect((await request(app).get('/api/events?category=Sports')).body.map((e) => e.title)).toEqual(['Sooner']);
    expect((await request(app).get('/api/events?q=late')).body.map((e) => e.title)).toEqual(['Later']);
  });

  test('past events are only listed with when=past', async () => {
    await eventStore.createEvent({ ...eventBody({ title: 'Old' }), startsAt: inDays(-3), endsAt: inDays(-3, 20), createdBy: organiser.email });
    expect((await request(app).get('/api/events')).body).toHaveLength(0);
    expect((await request(app).get('/api/events?when=past')).body.map((e) => e.title)).toEqual(['Old']);
  });

  test('unknown event gives 404', async () => {
    expect((await request(app).get('/api/events/999')).status).toBe(404);
  });

});

describe('registering and waitlist', () => {
  let eventId;
  beforeEach(async () => {
    eventId = (await organiser.agent.post('/api/events').send(eventBody({ capacity: 1 }))).body.id;
  });

  test('register gets a spot, a full event puts the next person on the waitlist', async () => {
    const a = await loginAs('student');
    const b = await loginAs('student');

    const first = await a.agent.post(`/api/events/${eventId}/register`);
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('registered');

    const second = await b.agent.post(`/api/events/${eventId}/register`);
    expect(second.body.status).toBe('waitlisted');
    expect(second.body.event.myRegistration.waitlistPosition).toBe(1);
  });

  test('cancelling moves the first person on the waitlist up and tells them', async () => {
    const a = await loginAs('student');
    const b = await loginAs('student');
    await a.agent.post(`/api/events/${eventId}/register`);
    await b.agent.post(`/api/events/${eventId}/register`);

    expect((await a.agent.delete(`/api/events/${eventId}/register`)).status).toBe(200);
    const view = await b.agent.get(`/api/events/${eventId}`);
    expect(view.body.myRegistration.status).toBe('registered');

    const notes = await b.agent.get('/api/notifications');
    expect(notes.body.notifications[0].title).toContain("You're in");
  });

  test('cant register twice, and must be verified', async () => {
    const a = await loginAs('student');
    await a.agent.post(`/api/events/${eventId}/register`);
    expect((await a.agent.post(`/api/events/${eventId}/register`)).status).toBe(409);

    const unverified = await loginAs('student', { verified: false });
    expect((await unverified.agent.post(`/api/events/${eventId}/register`)).status).toBe(403);
  });

  test('closed sign ups and cancelled events are rejected', async () => {
    const a = await loginAs('student');
    await eventStore.updateEvent(eventId, { signupDeadline: inDays(-1) });
    expect((await a.agent.post(`/api/events/${eventId}/register`)).body.error).toContain('closed');

    await eventStore.updateEvent(eventId, { status: 'cancelled' });
    expect((await a.agent.post(`/api/events/${eventId}/register`)).body.error).toContain('cancelled');
  });

  test('My Events lists what Im signed up for', async () => {
    const a = await loginAs('student');
    await a.agent.post(`/api/events/${eventId}/register`);
    const res = await a.agent.get('/api/events/mine');
    expect(res.body.map((e) => e.id)).toEqual([eventId]);
  });

  test('two people asking for the last spot at once cant both get it', async () => {
    const a = await loginAs('student');
    const b = await loginAs('student');
    const results = await Promise.all([
      a.agent.post(`/api/events/${eventId}/register`),
      b.agent.post(`/api/events/${eventId}/register`),
    ]);
    expect(results.map((r) => r.body.status).sort()).toEqual(['registered', 'waitlisted']);
  });
});

describe('organiser tools', () => {
  let eventId;
  let student;
  beforeEach(async () => {
    eventId = (await organiser.agent.post('/api/events').send(eventBody())).body.id;
    student = await loginAs('student');
    await student.agent.post(`/api/events/${eventId}/register`);
  });

  test('only the organiser who made it (or an admin) can manage it', async () => {
    const otherOrganiser = await loginAs('organiser');
    const admin = await loginAs('admin');
    expect((await otherOrganiser.agent.get(`/api/events/${eventId}/attendees`)).status).toBe(403);
    expect((await student.agent.get(`/api/events/${eventId}/attendees`)).status).toBe(403);
    expect((await otherOrganiser.agent.patch(`/api/events/${eventId}`).send({ title: 'x' })).status).toBe(403);
    expect((await admin.agent.get(`/api/events/${eventId}/attendees`)).status).toBe(200);
  });

  test('editing the location tells everyone signed up', async () => {
    const res = await organiser.agent.patch(`/api/events/${eventId}`).send({ location: 'Callan Hall' });
    expect(res.status).toBe(200);
    expect(res.body.location).toBe('Callan Hall');
    const notes = await student.agent.get('/api/notifications');
    expect(notes.body.notifications[0].title).toContain('Event updated');
  });

  test('capacity cant go below the number registered', async () => {
    const other = await loginAs('student');
    await other.agent.post(`/api/events/${eventId}/register`);
    const res = await organiser.agent.patch(`/api/events/${eventId}`).send({ capacity: 1 });
    expect(res.status).toBe(400);
  });

  test('raising the capacity moves people off the waitlist', async () => {
    const b = await loginAs('student');
    const c = await loginAs('student');
    await b.agent.post(`/api/events/${eventId}/register`);
    await c.agent.post(`/api/events/${eventId}/register`); //waitlisted, capacity is 2
    expect((await c.agent.get(`/api/events/${eventId}`)).body.myRegistration.status).toBe('waitlisted');

    await organiser.agent.patch(`/api/events/${eventId}`).send({ capacity: 3 }).expect(200);
    expect((await c.agent.get(`/api/events/${eventId}`)).body.myRegistration.status).toBe('registered');
  });

  test('cancelling the event tells everyone and stops edits', async () => {
    const res = await organiser.agent.post(`/api/events/${eventId}/cancel`).send({ reason: 'Room flooded' });
    expect(res.body.status).toBe('cancelled');
    const notes = await student.agent.get('/api/notifications');
    expect(notes.body.notifications[0].body).toContain('Room flooded');
    expect((await organiser.agent.patch(`/api/events/${eventId}`).send({ title: 'x' })).status).toBe(400);
    expect((await organiser.agent.post(`/api/events/${eventId}/cancel`)).status).toBe(409);
  });

  test('message everyone signed up', async () => {
    const res = await organiser.agent
      .post(`/api/events/${eventId}/message`)
      .send({ subject: 'Room change', message: 'Now in 1.2' });
    expect(res.body.sent).toBe(1);
  });

  test('attendee list downloads as csv', async () => {
    const res = await organiser.agent.get(`/api/events/${eventId}/attendees.csv`);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain(student.email);
  });

  test('reminders go out once in the 24 hours before', async () => {
    const start = new Date((await request(app).get(`/api/events/${eventId}`)).body.startsAt).getTime();
    expect(await sendDueReminders(start - 3 * 86400000)).toBe(0); //too early
    expect(await sendDueReminders(start - 3600000)).toBe(1);
    expect(await sendDueReminders(start - 1800000)).toBe(0); //already reminded
  });
});

describe('feedback', () => {
  let eventId;
  let student;
  beforeEach(async () => {
    const event = await eventStore.createEvent({
      ...eventBody(),
      startsAt: inDays(-2),
      endsAt: inDays(-2, 20),
      createdBy: organiser.email,
    });
    eventId = event.id;
    student = await loginAs('student');
    await eventStore.register(eventId, student.email);
  });

  test('registered people can rate a past event, organiser sees the summary', async () => {
    const res = await student.agent.post(`/api/events/${eventId}/feedback`).send({ rating: 4, comment: 'Good' });
    expect(res.status).toBe(201);
    expect(res.body.event.averageRating).toBe(4);

    const summary = await organiser.agent.get(`/api/events/${eventId}/feedback`);
    expect(summary.body).toMatchObject({ averageRating: 4, count: 1, breakdown: [0, 0, 0, 1, 0] });
    expect(summary.body.comments[0]).not.toHaveProperty('email'); //anonymous
  });

  test('people who didnt register cant leave feedback', async () => {
    const other = await loginAs('student');
    expect((await other.agent.post(`/api/events/${eventId}/feedback`).send({ rating: 5 })).status).toBe(403);
  });

  test('rating has to be 1 to 5', async () => {
    expect((await student.agent.post(`/api/events/${eventId}/feedback`).send({ rating: 6 })).status).toBe(400);
  });

  test('cant rate an event that hasnt happened yet', async () => {
    const futureId = (await organiser.agent.post('/api/events').send(eventBody())).body.id;
    await student.agent.post(`/api/events/${futureId}/register`);
    const res = await student.agent.post(`/api/events/${futureId}/feedback`).send({ rating: 5 });
    expect(res.status).toBe(400);
  });
});

describe('organiser applications and admin', () => {
  test('a student applies, the admin approves, they become an organiser for that society', async () => {
    const student = await loginAs('student');
    const admin = await loginAs('admin');

    const applied = await student.agent
      .post('/api/organiser-applications')
      .send({ societyName: 'Chess Society', role: 'Secretary', reason: 'We run chess nights' });
    expect(applied.status).toBe(201);
    expect((await student.agent.post('/api/organiser-applications').send({ societyName: 'X', role: 'Y' })).status).toBe(409);

    expect((await student.agent.get('/api/organiser-applications')).status).toBe(403);
    const pending = await admin.agent.get('/api/organiser-applications?status=pending');
    expect(pending.body.some((a) => a.id === applied.body.id)).toBe(true);

    const approved = await admin.agent.post(`/api/organiser-applications/${applied.body.id}/approve`);
    expect(approved.body.status).toBe('approved');
    expect((await admin.agent.post(`/api/organiser-applications/${applied.body.id}/reject`)).status).toBe(409);

    const me = await student.agent.get('/api/auth/me');
    expect(me.body.user.role).toBe('organiser');

    const society = await societyStore.findSocietyByName('chess society');
    const created = await student.agent.post('/api/events').send(eventBody({ societyId: society.id }));
    expect(created.status).toBe(201);
  });

  test('rejecting tells the student with the note', async () => {
    const student = await loginAs('student');
    const admin = await loginAs('admin');
    const { body } = await student.agent.post('/api/organiser-applications').send({ societyName: 'Fake Soc', role: 'Boss' });
    await admin.agent.post(`/api/organiser-applications/${body.id}/reject`).send({ note: 'Not a real society' }).expect(200);
    const notes = await student.agent.get('/api/notifications');
    expect(notes.body.notifications[0].body).toContain('Not a real society');
  });

  test('admin can list users and change roles, but not their own', async () => {
    const admin = await loginAs('admin');
    const student = await loginAs('student');
    expect((await student.agent.get('/api/admin/users')).status).toBe(403);

    const users = await admin.agent.get('/api/admin/users');
    expect(users.body.some((u) => u.email === student.email)).toBe(true);
    expect(users.body[0]).not.toHaveProperty('passwordHash');

    await admin.agent.patch(`/api/admin/users/${student.email}/role`).send({ role: 'organiser' }).expect(200);
    expect((await student.agent.get('/api/auth/me')).body.user.role).toBe('organiser');
    expect((await admin.agent.patch(`/api/admin/users/${admin.email}/role`).send({ role: 'student' })).status).toBe(400);
    expect((await admin.agent.patch(`/api/admin/users/${student.email}/role`).send({ role: 'king' })).status).toBe(400);

    const stats = await admin.agent.get('/api/admin/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.users).toBeGreaterThan(0);
  });
});

describe('profile', () => {
  test('profile adds the name and society, /me stays the same', async () => {
    const society = await societyStore.createSociety({ name: 'CompSoc' });
    const linked = await loginAs('organiser', { societyId: society.id });

    const before = await linked.agent.get('/api/auth/profile');
    expect(before.status).toBe(200);
    expect(before.body.user).toMatchObject({ email: linked.email, name: null, societyId: society.id, societyName: 'CompSoc' });

    const changed = await linked.agent.patch('/api/auth/profile').send({ name: '  Aoife Byrne ' });
    expect(changed.status).toBe(200);
    expect(changed.body.user.name).toBe('Aoife Byrne');

    const me = await linked.agent.get('/api/auth/me');
    expect(me.body.user).toEqual({ email: linked.email, role: 'organiser', verified: true });
  });

  test('name has a length limit and you have to be logged in', async () => {
    const student = await loginAs('student');
    expect((await student.agent.patch('/api/auth/profile').send({ name: 'x'.repeat(81) })).status).toBe(400);
    expect((await request(app).get('/api/auth/profile')).status).toBe(401);
    expect((await request(app).patch('/api/auth/profile').send({ name: 'x' })).status).toBe(401);
  });
});

describe('societies', () => {
  test('list, view, follow and unfollow', async () => {
    const society = await societyStore.createSociety({ name: 'Hiking Club' });
    const student = await loginAs('student');

    expect((await request(app).get('/api/societies')).body.map((s) => s.name)).toEqual(['Hiking Club']);
    const followed = await student.agent.post(`/api/societies/${society.id}/follow`);
    expect(followed.body).toMatchObject({ following: true, followerCount: 1 });
    const unfollowed = await student.agent.delete(`/api/societies/${society.id}/follow`);
    expect(unfollowed.body).toMatchObject({ following: false, followerCount: 0 });
    expect((await request(app).get('/api/societies/99')).status).toBe(404);
  });

  test('only admins can create societies', async () => {
    const admin = await loginAs('admin');
    expect((await organiser.agent.post('/api/societies').send({ name: 'New' })).status).toBe(403);
    expect((await admin.agent.post('/api/societies').send({ name: 'New' })).status).toBe(201);
    expect((await admin.agent.post('/api/societies').send({ name: 'new' })).status).toBe(409);
  });
});
