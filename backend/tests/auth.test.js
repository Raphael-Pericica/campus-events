//tests for the account routes (register, login, logout, me)
//run them with npm test
const request = require('supertest');

//dont send real emails during tests jest swaps sendEmail for a fake we can inspect
jest.mock('../src/utils/sendEmail');

const REGISTER = '/api/auth/register';
const LOGIN = '/api/auth/login';
const LOGOUT = '/api/auth/logout';
const ME = '/api/auth/me';
const EMAIL = 'test@mumail.ie';
const PASSWORD = 'correct-horse-battery';

let app;
let sendEmail;

//the stores and rate limiters keep their data in memory, so every test gets a
//fresh copy of the app. Otherwise accounts and limits would leak between tests
beforeEach(() => {
  jest.resetModules();
  app = require('../src/app');
  sendEmail = require('../src/utils/sendEmail');
});

afterEach(() => {
  jest.restoreAllMocks(); //puts anything a test changed back
});

//an "agent" is like one browser it remembers cookies between requests
//so after logging in the next request is sent with the session cookie
function browser() {
  return request.agent(app);
}

//the Set-Cookie header the server sent back as one string (or '' if none)
function setCookie(res) {
  return (res.headers['set-cookie'] || []).join('; ');
}

describe('POST /register', () => {
  test('rejects emails that are not @mumail.ie', async () => {
    const res = await request(app).post(REGISTER).send({ email: 'test@gmail.com', password: PASSWORD });
    expect(res.status).toBe(400);
  });

  test('rejects passwords shorter than 8 characters', async () => {
    const res = await request(app).post(REGISTER).send({ email: EMAIL, password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/at least 8/);
  });

  test('rejects passwords over 72 bytes', async () => {
    const res = await request(app).post(REGISTER).send({ email: EMAIL, password: 'a'.repeat(73) });
    expect(res.status).toBe(400);
  });

  test('creates the account, logs in, and never sends back the password hash', async () => {
    const res = await request(app).post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ email: EMAIL, role: 'student', verified: false });
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);

    //the session cookie is set and JavaScript in the page cant read it
    expect(setCookie(res)).toMatch(/session=/);
    expect(setCookie(res)).toMatch(/HttpOnly/i);
  });

  test('the same email cant register twice (case and spaces ignored)', async () => {
    await request(app).post(REGISTER).send({ email: EMAIL, password: PASSWORD });
    const res = await request(app).post(REGISTER).send({ email: '  TEST@mumail.ie ', password: PASSWORD });
    expect(res.status).toBe(409);
  });
});

describe('POST /register limits', () => {
  test('one device gets 50 sign up attempts every hour', async () => {
    //bad emails so bcrypt doesnt run and the test stays fast
    for (let i = 1; i <= 50; i++) {
      const res = await request(app).post(REGISTER).send({ email: 'test@gmail.com', password: PASSWORD });
      expect(res.status).toBe(400);
    }
    const res = await request(app).post(REGISTER).send({ email: 'test@gmail.com', password: PASSWORD });
    expect(res.status).toBe(429);
  });
});

describe('POST /login', () => {
  beforeEach(async () => {
    await request(app).post(REGISTER).send({ email: EMAIL, password: PASSWORD });
  });

  test('one device gets 100 login attempts every 15 minutes', async () => {
    //missing passwords so bcrypt doesnt run and the test stays fast
    for (let i = 1; i <= 100; i++) {
      const res = await request(app).post(LOGIN).send({ email: EMAIL });
      expect(res.status).toBe(400);
    }
    const res = await request(app).post(LOGIN).send({ email: EMAIL });
    expect(res.status).toBe(429);
  });

  test('correct logins dont use up the device limit', async () => {
    jest.spyOn(require('bcryptjs'), 'compare').mockResolvedValue(true); //skip bcrypt to stay fast
    for (let i = 1; i <= 101; i++) {
      const res = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
      expect(res.status).toBe(200);
    }
  });

  test('the old password cant start a session if a reset finishes during the check', async () => {
    const bcrypt = require('bcryptjs');
    const userStore = require('../src/stores/userStore');
    const realCompare = bcrypt.compare;

    //the password changes while bcrypt is still checking the old one
    jest.spyOn(bcrypt, 'compare').mockImplementationOnce(async (password, hash) => {
      const isMatch = await realCompare(password, hash);
      await userStore.setPasswordHash(EMAIL, 'a-different-hash');
      return isMatch;
    });

    const res = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(401);
    expect(setCookie(res)).not.toMatch(/session=/);
  });

  test('the right password logs in and sets the session cookie', async () => {
    const res = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(EMAIL);
    expect(setCookie(res)).toMatch(/session=/);
  });

  test('email is not case sensitive', async () => {
    const res = await request(app).post(LOGIN).send({ email: 'Test@MUMAIL.ie', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  test('a wrong password and an unknown email give the exact same reply', async () => {
    const wrongPassword = await request(app).post(LOGIN).send({ email: EMAIL, password: 'wrong-password' });
    const noAccount = await request(app)
      .post(LOGIN)
      .send({ email: 'nobody@mumail.ie', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(noAccount.status).toBe(401);
    expect(wrongPassword.body).toEqual(noAccount.body);
    expect(setCookie(wrongPassword)).not.toMatch(/session=/);
  });

  test('missing email or password gives 400', async () => {
    const res = await request(app).post(LOGIN).send({ email: EMAIL });
    expect(res.status).toBe(400);
  });

  test('after 10 failed logins the account is blocked, even with the right password', async () => {
    for (let i = 1; i <= 10; i++) {
      const res = await request(app).post(LOGIN).send({ email: EMAIL, password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const res = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(429);
  });

  test('successful logins dont count towards that limit', async () => {
    for (let i = 1; i <= 12; i++) {
      const res = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
      expect(res.status).toBe(200);
    }
  });
});

describe('GET /me and POST /logout', () => {
  test('/me without logging in gives 401', async () => {
    const res = await request(app).get(ME);
    expect(res.status).toBe(401);
  });

  test('a session stops working after 7 days', async () => {
    const agent = browser();
    await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 7 * 24 * 60 * 60 * 1000 + 1000);

    const res = await agent.get(ME);
    expect(res.status).toBe(401);
  });

  test('a badly encoded cookie gives 401 not a crash', async () => {
    const me = await request(app).get(ME).set('Cookie', 'session=%');
    expect(me.status).toBe(401);

    const out = await request(app).post(LOGOUT).set('Cookie', 'session=%');
    expect(out.status).toBe(200);
  });

  test('logging in again ends the session that browser had before', async () => {
    const first = await request(app).post(REGISTER).send({ email: EMAIL, password: PASSWORD });
    const oldCookie = first.headers['set-cookie'][0].split(';')[0];

    const second = await request(app)
      .post(LOGIN)
      .set('Cookie', oldCookie)
      .send({ email: EMAIL, password: PASSWORD });
    expect(second.status).toBe(200);

    const res = await request(app).get(ME).set('Cookie', oldCookie);
    expect(res.status).toBe(401);
  });

  test('/me with a made up cookie gives 401', async () => {
    const res = await request(app).get(ME).set('Cookie', 'session=not-a-real-token');
    expect(res.status).toBe(401);
  });

  test('/me after logging in returns the user', async () => {
    const agent = browser();
    await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    const res = await agent.get(ME);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ email: EMAIL, role: 'student', verified: false });
  });

  test('logging out ends the session', async () => {
    const agent = browser();
    await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    const out = await agent.post(LOGOUT);
    expect(out.status).toBe(200);

    const res = await agent.get(ME);
    expect(res.status).toBe(401);
  });

  test('verified becomes true once the email code is confirmed', async () => {
    const agent = browser();
    await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    await agent.post('/api/auth/verify-email/send').send({ email: EMAIL });
    const { text } = sendEmail.mock.calls.at(-1)[0];
    const code = text.match(/code is: (\d{6})/)[1];
    await agent.post('/api/auth/verify-email/confirm').send({ email: EMAIL, code });

    const res = await agent.get(ME);
    expect(res.body.user.verified).toBe(true);
  });
});

describe('password reset and login together', () => {
  test('forgot password only sends a code if the account exists', async () => {
    await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@mumail.ie' });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('after a reset the old password stops working, the new one works, and old sessions are logged out', async () => {
    const agent = browser();
    await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });

    await request(app).post('/api/auth/forgot-password').send({ email: EMAIL });
    const { text } = sendEmail.mock.calls.at(-1)[0];
    const code = text.match(/code is: (\d{6})/)[1];

    const reset = await request(app)
      .post('/api/auth/reset-password')
      .send({ email: EMAIL, code, newPassword: 'a-brand-new-password' });
    expect(reset.status).toBe(200);

    //the browser that was logged in before the reset is now logged out
    const me = await agent.get(ME);
    expect(me.status).toBe(401);

    const oldLogin = await request(app).post(LOGIN).send({ email: EMAIL, password: PASSWORD });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post(LOGIN)
      .send({ email: EMAIL, password: 'a-brand-new-password' });
    expect(newLogin.status).toBe(200);
  });
});
