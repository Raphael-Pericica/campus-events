//tests for the email verification routes (send code + confirm code)
//run them with npm test
const request = require('supertest'); //sends fake requests to the app no real server needed

//dont send real emails in tests, jest swaps sendEmail for a fake we can check
jest.mock('../src/utils/sendEmail');

const SEND = '/api/auth/verify-email/send';
const CONFIRM = '/api/auth/verify-email/confirm';
const EMAIL = 'test@mumail.ie';

let app;
let sendEmail;

//the store and rate limiters keep their data in memory, so load a fresh app for every test
//otherwise one test would use up the limits for the next one
beforeEach(() => {
  jest.resetModules();
  app = require('../src/app');
  sendEmail = require('../src/utils/sendEmail');
});

afterEach(() => {
  jest.restoreAllMocks(); //puts Date.now back if a test changed it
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

describe('POST /send', () => {
  test('rejects emails that arent @mumail.ie', async () => {
    const res = await request(app).post(SEND).send({ email: 'test@gmail.com' });
    expect(res.status).toBe(400);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('rejects a missing email', async () => {
    const res = await request(app).post(SEND).send({});
    expect(res.status).toBe(400);
  });

  test('sends a 6 digit code to a valid email', async () => {
    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe(EMAIL);
    expect(lastCode()).toMatch(/^\d{6}$/);
  });

  test('upper case and spaces are cleaned up', async () => {
    const res = await request(app).post(SEND).send({ email: '  Test@MUMAIL.ie ' });
    expect(res.status).toBe(200);
    expect(sendEmail.mock.calls[0][0].to).toBe(EMAIL);
  });

  test('asking again within 60 seconds is blocked', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(429);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  test('a new code after the cooldown replaces the old one', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const oldCode = lastCode();

    skipAhead(61 * 1000);
    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(200);
    const newCode = lastCode();

    //make sure the codes are actually different so the test means something
    if (newCode !== oldCode) {
      const oldRes = await request(app).post(CONFIRM).send({ email: EMAIL, code: oldCode });
      expect(oldRes.status).toBe(400);
    }
    const newRes = await request(app).post(CONFIRM).send({ email: EMAIL, code: newCode });
    expect(newRes.status).toBe(200);
  });

  test('if the email fails to send it returns 500 and you can try again straight away', async () => {
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {}); //keep the test output clean

    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(500);

    //no cooldown because nothing was sent
    const retry = await request(app).post(SEND).send({ email: EMAIL });
    expect(retry.status).toBe(200);
  });

  test('if a resend fails the old code still works', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const oldCode = lastCode();

    skipAhead(61 * 1000);
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(500);

    const confirm = await request(app).post(CONFIRM).send({ email: EMAIL, code: oldCode });
    expect(confirm.status).toBe(200);
  });

  test('already verified emails cant ask for another code', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    await request(app).post(CONFIRM).send({ email: EMAIL, code: lastCode() });

    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already verified/);
  });

  test('one device can only ask for 5 codes every 15 minutes', async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await request(app).post(SEND).send({ email: `student${i}@mumail.ie` });
      expect(res.status).toBe(200);
    }
    const res = await request(app).post(SEND).send({ email: 'student6@mumail.ie' });
    expect(res.status).toBe(429);
  });
});

describe('POST /confirm', () => {
  test('rejects a missing or badly formatted code', async () => {
    const noCode = await request(app).post(CONFIRM).send({ email: EMAIL });
    expect(noCode.status).toBe(400);

    const letters = await request(app).post(CONFIRM).send({ email: EMAIL, code: 'abcdef' });
    expect(letters.status).toBe(400);
  });

  test('rejects if no code was ever requested', async () => {
    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code: '123456' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/No code found/);
  });

  test('the right code verifies the email', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code: lastCode() });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Email verified' });
  });

  test('a code cant be used twice', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const code = lastCode();
    await request(app).post(CONFIRM).send({ email: EMAIL, code });

    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code });
    expect(res.status).toBe(400);
  });

  test('a wrong code says how many attempts are left', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const wrong = lastCode() === '000000' ? '111111' : '000000';

    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code: wrong });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Incorrect code. 4 attempt(s) left');
  });

  test('after 5 wrong codes the code is deleted', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 1; i <= 4; i++) {
      const res = await request(app).post(CONFIRM).send({ email: EMAIL, code: wrong });
      expect(res.status).toBe(400);
    }
    const fifth = await request(app).post(CONFIRM).send({ email: EMAIL, code: wrong });
    expect(fifth.status).toBe(429);

    //even the right code doesnt work now
    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code });
    expect(res.status).toBe(400);
  });

  test('an expired code is rejected', async () => {
    await request(app).post(SEND).send({ email: EMAIL });
    const code = lastCode();

    skipAhead(11 * 60 * 1000); //codes last 10 minutes
    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/);
  });
});
