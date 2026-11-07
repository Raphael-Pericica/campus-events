//tests for the email verification routes (send code + confirm code)
//run them with npm test
const request = require('supertest'); //sends fake requests to the app no real server needed

//dont send real emails in tests, jest swaps sendEmail for a fake we can check
jest.mock('../src/utils/sendEmail');

const SEND = '/api/auth/verify-email/send';
const CONFIRM = '/api/auth/verify-email/confirm';
const REGISTER = '/api/auth/register';
const EMAIL = 'test@mumail.ie';
const PASSWORD = 'correct-horse-battery';

let app;
let sendEmail;
let agent; //a browser that is logged in to the EMAIL account

//the store and rate limiters keep their data in memory, so load a fresh app for every test
//otherwise one test would use up the limits for the next one
beforeEach(async () => {
  jest.resetModules();
  app = require('../src/app');
  sendEmail = require('../src/utils/sendEmail');

  agent = request.agent(app);
  await agent.post(REGISTER).send({ email: EMAIL, password: PASSWORD });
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

  test('you have to be logged in', async () => {
    const res = await request(app).post(SEND).send({ email: EMAIL });
    expect(res.status).toBe(401);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('the code goes to the logged in account, not an email in the body', async () => {
    const res = await agent.post(SEND).send({ email: 'someone.else@mumail.ie' });
    expect(res.status).toBe(200);
    expect(sendEmail.mock.calls[0][0].to).toBe(EMAIL);
  });

  test('changing the email in the body cant get around the per email limit', async () => {
    app.set('trust proxy', true); //only in tests, lets X-Forwarded-For set req.ip
    const statuses = [];
    for (let i = 1; i <= 6; i++) {
      skipAhead(61 * 1000); //get past the 60 second cooldown
      const res = await agent
        .post(SEND)
        .set('X-Forwarded-For', `10.0.0.${i}`)
        .send({ email: `student${i}@mumail.ie` });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });

  test('sends a 6 digit code to the account', async () => {
    const res = await agent.post(SEND);
    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe(EMAIL);
    expect(lastCode()).toMatch(/^\d{6}$/);
  });


  test('asking again within 60 seconds is blocked', async () => {
    await agent.post(SEND);
    const res = await agent.post(SEND);
    expect(res.status).toBe(429);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  test('a new code after the cooldown replaces the old one', async () => {
    await agent.post(SEND);
    const oldCode = lastCode();

    skipAhead(61 * 1000);
    const res = await agent.post(SEND);
    expect(res.status).toBe(200);
    const newCode = lastCode();

    //make sure the codes are actually different so the test means something
    if (newCode !== oldCode) {
      const oldRes = await agent.post(CONFIRM).send({ code: oldCode });
      expect(oldRes.status).toBe(400);
    }
    const newRes = await agent.post(CONFIRM).send({ code: newCode });
    expect(newRes.status).toBe(200);
  });

  test('if the email fails to send it returns 500 and you can try again straight away', async () => {
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {}); //keep the test output clean

    const res = await agent.post(SEND);
    expect(res.status).toBe(500);

    //no cooldown because nothing was sent
    const retry = await agent.post(SEND);
    expect(retry.status).toBe(200);
  });

  test('if a resend fails the old code still works', async () => {
    await agent.post(SEND);
    const oldCode = lastCode();

    skipAhead(61 * 1000);
    sendEmail.mockRejectedValueOnce(new Error('brevo is down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await agent.post(SEND);
    expect(res.status).toBe(500);

    const confirm = await agent.post(CONFIRM).send({ code: oldCode });
    expect(confirm.status).toBe(200);
  });

  test('already verified emails cant ask for another code', async () => {
    await agent.post(SEND);
    await agent.post(CONFIRM).send({ code: lastCode() });

    const res = await agent.post(SEND);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already verified/);
  });

  test('more than 5 students on the same Wi-Fi can all get a code', async () => {
    for (let i = 1; i <= 6; i++) {
      const student = request.agent(app);
      await student.post(REGISTER).send({ email: `student${i}@mumail.ie`, password: PASSWORD });

      const res = await student.post(SEND);
      expect(res.status).toBe(200);
    }
  });

  test('logged out requests dont use up the per device limit', async () => {
    for (let i = 1; i <= 60; i++) {
      const res = await request(app).post(SEND);
      expect(res.status).toBe(401);
    }
    const res = await agent.post(SEND);
    expect(res.status).toBe(200);
  });

  test('one device can only ask for 50 codes every 15 minutes', async () => {
    app.set('trust proxy', true); //only in tests, lets X-Forwarded-For set req.ip
    for (let i = 1; i <= 51; i++) {
      const student = request.agent(app);
      //each student signs up from a different ip so the sign up limit doesnt get in the way
      await student
        .post(REGISTER)
        .set('X-Forwarded-For', `10.1.0.${i}`)
        .send({ email: `student${i}@mumail.ie`, password: PASSWORD });

      //but they all ask for their code from the same ip like on campus wifi
      const res = await student.post(SEND).set('X-Forwarded-For', '10.9.9.9');
      expect(res.status).toBe(i <= 50 ? 200 : 429);
    }
  }, 30000); //51 sign ups all hash a password so it needs longer than the normal 5 secs
});

describe('POST /confirm', () => {

  test('logged out requests dont use up the per device limit', async () => {
    await agent.post(SEND);
    const code = lastCode();

    for (let i = 1; i <= 30; i++) {
      const res = await request(app).post(CONFIRM).send({ code: '000000' });
      expect(res.status).toBe(401);
    }
    const res = await agent.post(CONFIRM).send({ code });
    expect(res.status).toBe(200);
  });

  test('you have to be logged in', async () => {
    await agent.post(SEND);
    const res = await request(app).post(CONFIRM).send({ email: EMAIL, code: lastCode() });
    expect(res.status).toBe(401);
  });

  test('a code only verifies the account that is logged in', async () => {
    const other = request.agent(app);
    await other.post(REGISTER).send({ email: 'other@mumail.ie', password: PASSWORD });

    await agent.post(SEND);
    const res = await other.post(CONFIRM).send({ email: EMAIL, code: lastCode() });
    expect(res.status).toBe(400); //other has no code of its own

    const me = await agent.get('/api/auth/me');
    expect(me.body.user.verified).toBe(false);
  });

  test('rejects a missing or badly formatted code', async () => {
    const noCode = await agent.post(CONFIRM).send({});
    expect(noCode.status).toBe(400);

    const letters = await agent.post(CONFIRM).send({ code: 'abcdef' });
    expect(letters.status).toBe(400);
  });

  test('rejects if no code was ever requested', async () => {
    const res = await agent.post(CONFIRM).send({ code: '123456' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/No code found/);
  });

  test('the right code verifies the email', async () => {
    await agent.post(SEND);
    const res = await agent.post(CONFIRM).send({ code: lastCode() });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Email verified' });
  });

  test('a code cant be used twice', async () => {
    await agent.post(SEND);
    const code = lastCode();
    await agent.post(CONFIRM).send({ code });

    const res = await agent.post(CONFIRM).send({ code });
    expect(res.status).toBe(400);
  });

  test('a wrong code says how many attempts are left', async () => {
    await agent.post(SEND);
    const wrong = lastCode() === '000000' ? '111111' : '000000';

    const res = await agent.post(CONFIRM).send({ code: wrong });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Incorrect code. 4 attempt(s) left');
  });

  test('after 5 wrong codes the code is deleted', async () => {
    await agent.post(SEND);
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 1; i <= 4; i++) {
      const res = await agent.post(CONFIRM).send({ code: wrong });
      expect(res.status).toBe(400);
    }
    const fifth = await agent.post(CONFIRM).send({ code: wrong });
    expect(fifth.status).toBe(429);

    //even the right code doesnt work now
    const res = await agent.post(CONFIRM).send({ code });
    expect(res.status).toBe(400);
  });

  test('an expired code is rejected', async () => {
    await agent.post(SEND);
    const code = lastCode();

    skipAhead(11 * 60 * 1000); //codes last 10 minutes
    const res = await agent.post(CONFIRM).send({ code });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/);
  });
});
