'use strict';

require('./setup');
const request = require('supertest');
const { buildApp } = require('../src/index');

let app;
beforeAll(async () => {
  app = await buildApp();
});

const sample = {
  username: 'alice',
  email: 'alice@example.com',
  password: 'longenoughpw',
  channelName: 'Alice TV',
};

describe('auth', () => {
  test('register returns tokens and user', async () => {
    const res = await request(app).post('/api/auth/register').send(sample);
    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe('alice');
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
  });

  test('register rejects duplicate', async () => {
    await request(app).post('/api/auth/register').send(sample);
    const res = await request(app).post('/api/auth/register').send(sample);
    expect(res.status).toBe(409);
  });

  test('login with email works', async () => {
    await request(app).post('/api/auth/register').send(sample);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ emailOrUsername: sample.email, password: sample.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
  });

  test('login with wrong password fails', async () => {
    await request(app).post('/api/auth/register').send(sample);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ emailOrUsername: 'alice', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });

  test('me returns current user with valid bearer', async () => {
    const reg = await request(app).post('/api/auth/register').send(sample);
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${reg.body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('alice');
  });

  test('me rejects missing token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
