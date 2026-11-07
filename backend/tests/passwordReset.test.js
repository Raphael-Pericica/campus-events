//tests for the password reset routes (forgot password + reset password)
//run them with npm test
const request = require('supertest'); //sends fake requests to the app no real server needed
const bcrypt = require('bcryptjs'); //to check the new password was actually saved

//dont send real emails in tests, jest swaps sendEmail for a fake we can check
jest.mock('../src/utils/sendEmail');

const FORGOT = '/api/auth/forgot-password';
const RESET = '/api/auth/reset-password';
const EMAIL = 'test@mumail.ie';
const NEW_PASSWORD = 'newPassword123';
const GENERIC_REPLY = { message: 'If that email has an account, a reset code has been sent' };

let app;
let sendEmail;
let store;

//the store and rate limiters keep their data in memory, so load a fresh app for every test
//otherwise one test would use up the limits for the next one
beforeEach(async () => {
  jest.resetModules();
  app = require('../src/app');
  sendEmail = require('../src/utils/sendEmail');
  store = require('../src/stores/passwordStore');

    //reset codes only go to real accounts so the tests need one to exist
    const userStore = require('../src/stores/userStore');
    await userStore.createUser({ email: EMAIL, passwordHash: 'not-a-real-hash' });
});

afterEach(() => {
  jest.restoreAllMocks(); //puts Date.now and userExists back if a test changed them
});

//pull the 6 digit code out of the last email that was "sent"
function lastCode() {
  const { text } = sendEmail.mock.calls.at(-1)[0];
  return text.match(/code is: (\d{6})/)[1];
}

//pretend time has moved forward
function skipAhead(ms) {
  const now = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(now + ms);
}

//a code that is definitely wrong
function wrongCode(code) {
  return code === '000000' ? '111111' : '000000';
}

//ask for a code and give it back
async function getCode(email = EMAIL) {
  await request(app).post(FORGOT).send({ email });
  return lastCode();
}

//make each request look like it came from a different device
//so the per device limit (5) doesnt get in the way and we can test the per email limit
function fromDevice(n) {
  app.set('trust proxy', true); //only in tests, lets X-Forwarded-For set req.ip
  return request(app).post(FORGOT).set('X-Forwarded-For', `10.0.0.${n}`);
}

describe('POST /forgot-password', () => {
  test('rejects emails that arent @mumail.ie', async () => {
    const res = await request(app).post(FORGOT).send({ email: 'test@gmail.com' });
    expect(res.status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('sends a 6 digit code to an account', async () => {
    const res = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_REPLY);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe(EMAIL);
    expect(lastCode()).toMatch(/^\d{6}$/);
  });

  test('a missing account gets the same reply and no email', async () => {
    jest.spyOn(store, 'userExists').mockResolvedValue(false);

    const res = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_REPLY);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('asking again within 60 seconds gives the generic reply not a 429', async () => {
    await request(app).post(FORGOT).send({ email: EMAIL });
    const res = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(GENERIC_REPLY);
    expect(sendEmail).toHaveBeenCalledTimes(1); //no second email
  });

  test('a new code after the cooldown replaces the old one', async () => {
    const oldCode = await getCode();

    skipAhead(61 * 1000);
    const newCode = await getCode();

    //make sure the codes are actually different so the test means something
    if (newCode !== oldCode) {
      const oldRes = await request(app)
        .post(RESET)
        .send({ email: EMAIL, code: oldCode, newPassword: NEW_PASSWORD });
      expect(oldRes.status).toBe(400);
    }
    const newRes = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: newCode, newPassword: NEW_PASSWORD });
    expect(newRes.status).toBe(200);
  });

  test('if the email fails to send it returns 500 and you can try again straight away', async () => {
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {}); //keep the test output clean

    const res = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(res.status).toBe(500);

    //no cooldown because nothing was sent
    const retry = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(retry.status).toBe(200);
  });

  test('if a resend fails the old code still works', async () => {
    const oldCode = await getCode();

    skipAhead(61 * 1000);
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(FORGOT).send({ email: EMAIL });
    expect(res.status).toBe(500);

    const reset = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: oldCode, newPassword: NEW_PASSWORD });
    expect(reset.status).toBe(200);
  });

  test('bad email formats dont count towards the per email limit', async () => {
    for (let i = 1; i <= 6; i++) {
      const res = await fromDevice(i).send({ email: 'test@gmail.com' });
      expect(res.status).toBe(400); //never 429
    }
  });

  test('failed sends dont count towards the per email limit', async () => {
    sendEmail.mockRejectedValue(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    for (let i = 1; i <= 6; i++) {
      const res = await fromDevice(i).send({ email: EMAIL });
      expect(res.status).toBe(500); //never 429
    }
  });

  test('real and missing accounts both hit the per email limit on the 6th request', async () => {
    //only ghost@mumail.ie has no account
    jest.spyOn(store, 'userExists').mockImplementation(async (email) => email !== 'ghost@mumail.ie');

    //if these were different an attacker could tell which emails have accounts
    for (const email of [EMAIL, 'ghost@mumail.ie']) {
      const statuses = [];
      for (let i = 1; i <= 6; i++) {
        const res = await fromDevice(i).send({ email });
        statuses.push(res.status);
      }
      expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    }
  });

  test('one device can only ask for 5 codes every 15 minutes', async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await request(app).post(FORGOT).send({ email: `student${i}@mumail.ie` });
      expect(res.status).toBe(200);
    }
    const res = await request(app).post(FORGOT).send({ email: 'student6@mumail.ie' });
    expect(res.status).toBe(429);
  });
});

describe('POST /reset-password', () => {
  test('rejects a missing or badly formatted code', async () => {
    const noCode = await request(app).post(RESET).send({ email: EMAIL, newPassword: NEW_PASSWORD });
    expect(noCode.status).toBe(400);

    const letters = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: 'abcdef', newPassword: NEW_PASSWORD });
    expect(letters.status).toBe(400);
  });

  test('rejects a password that is too short or too long', async () => {
    const code = await getCode();

    const short = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: 'short' });
    expect(short.status).toBe(400);
    expect(short.body.error).toMatch(/at least 8/);

    const long = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code, newPassword: 'a'.repeat(73) });
    expect(long.status).toBe(400);
    expect(long.body.error).toMatch(/too long/);
  });

  test('a bad password doesnt use up a guess', async () => {
    const code = await getCode();

    //more bad passwords than there are guesses
    for (let i = 1; i <= 6; i++) {
      await request(app)
        .post(RESET)
        .send({ email: EMAIL, code: wrongCode(code), newPassword: 'short' });
    }

    const res = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(200);
  });

  test('rejects if no code was ever requested', async () => {
    const res = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: '123456', newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Invalid or expired/);
  });

  test('the right code saves the new password', async () => {
    const code = await getCode();

    const res = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Password updated' });
    expect(await bcrypt.compare(NEW_PASSWORD, await store.getPasswordHash(EMAIL))).toBe(true);
  });

  test('a code cant be used twice', async () => {
    const code = await getCode();
    await request(app).post(RESET).send({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    const res = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: 'another123' });
    expect(res.status).toBe(400);
  });

  test('two correct requests at the same time only one works', async () => {
    const code = await getCode();

    const [a, b] = await Promise.all([
      request(app).post(RESET).send({ email: EMAIL, code, newPassword: 'passwordAAA1' }),
      request(app).post(RESET).send({ email: EMAIL, code, newPassword: 'passwordBBB2' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 400]);

    //the saved password is the one from the request that worked
    const winner = a.status === 200 ? 'passwordAAA1' : 'passwordBBB2';
    expect(await bcrypt.compare(winner, await store.getPasswordHash(EMAIL))).toBe(true);
  });

  test('a wrong code says how many attempts are left', async () => {
    const code = await getCode();

    const res = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: wrongCode(code), newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Incorrect code. 4 attempt(s) left');
  });

  test('after 5 wrong codes the code is deleted', async () => {
    const code = await getCode();
    const wrong = wrongCode(code);

    for (let i = 1; i <= 4; i++) {
      const res = await request(app)
        .post(RESET)
        .send({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
      expect(res.status).toBe(400);
    }
    const fifth = await request(app)
      .post(RESET)
      .send({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
    expect(fifth.status).toBe(429);

    //even the right code doesnt work now
    const res = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
  });

  test('an expired code is rejected', async () => {
    const code = await getCode();

    skipAhead(16 * 60 * 1000); //reset codes last 15 minutes
    const res = await request(app).post(RESET).send({ email: EMAIL, code, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/);
  });
});
