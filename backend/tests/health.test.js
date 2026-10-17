//basic tests that the app is set up correctly
//run them with npm test
const request = require('supertest'); //sends fake requests to the app no real server needed
const app = require('../src/app');

describe('GET /health', () => {
  test('replies 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('error handling', () => {
  test('unknown routes reply 404 with a JSON error', async () => {
    const res = await request(app).get('/this-route-does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  test('invalid JSON replies 400 with a JSON error, not an HTML page', async () => {
    const res = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{ this is not valid json');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });
});
