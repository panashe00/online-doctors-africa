import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

describe('identity (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let consoleOutput: jest.SpyInstance;

  beforeAll(async () => {
    consoleOutput = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    ({ app } = await createApp());
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
    consoleOutput.mockRestore();
  });

  async function challenge() {
    const email = `${randomUUID()}@example.test`;
    const response = await request(app.getHttpServer())
      .post('/auth/otp')
      .set('Origin', 'http://127.0.0.1:3000')
      .send({ identifier: email, intent: 'signup' })
      .expect(201);
    const message = String(consoleOutput.mock.calls.at(-1)?.[0]);
    const code = message.match(/\b\d{6}\b/)?.[0];
    expect(code).toBeDefined();
    return { email, challengeId: response.body.challengeId as string, code: code! };
  }

  async function signUp() {
    const otp = await challenge();
    const response = await request(app.getHttpServer())
      .post('/auth/verify')
      .set('Origin', 'http://127.0.0.1:3000')
      .send({ challengeId: otp.challengeId, code: otp.code })
      .expect(201);
    return { ...otp, response, cookies: cookieHeader(response.headers['set-cookie']) };
  }

  function cookieHeader(cookies: string | string[] | undefined): string {
    return (typeof cookies === 'string' ? [cookies] : (cookies ?? []))
      .map((cookie) => cookie.split(';')[0])
      .join('; ');
  }

  it('rotates refresh tokens and revokes the session on reuse', async () => {
    const { cookies } = await signUp();
    const rotated = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Origin', 'http://127.0.0.1:3000')
      .set('Cookie', cookies)
      .expect(200);
    const nextCookies = cookieHeader(rotated.headers['set-cookie']);
    expect(nextCookies).not.toBe(cookies);
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Origin', 'http://127.0.0.1:3000')
      .set('Cookie', cookies)
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Origin', 'http://127.0.0.1:3000')
      .set('Cookie', nextCookies)
      .expect(401);
  });

  it('rejects a context the user does not hold', async () => {
    const { cookies } = await signUp();
    await request(app.getHttpServer())
      .post('/auth/switch-context')
      .set('Origin', 'http://127.0.0.1:3000')
      .set('Cookie', cookies)
      .send({ role: 'platform_admin' })
      .expect(403);
  });

  it('switches to an active seeded role without a new login', async () => {
    const { response, cookies } = await signUp();
    await prisma.userRole.create({ data: { userId: response.body.userId, role: 'nurse' } });
    const switched = await request(app.getHttpServer())
      .post('/auth/switch-context')
      .set('Origin', 'http://127.0.0.1:3000')
      .set('Cookie', cookies)
      .send({ role: 'nurse' })
      .expect(200);
    expect(switched.body.activeContext.role).toBe('nurse');
    const session = await request(app.getHttpServer())
      .get('/auth/session')
      .set('Cookie', cookieHeader(switched.headers['set-cookie']))
      .expect(200);
    expect(session.body.activeContext.role).toBe('nurse');
  });

  it('rejects an expired OTP', async () => {
    const otp = await challenge();
    await prisma.otpChallenge.update({
      where: { id: otp.challengeId },
      data: { expiresAt: new Date(0) },
    });
    await request(app.getHttpServer())
      .post('/auth/verify')
      .set('Origin', 'http://127.0.0.1:3000')
      .send({ challengeId: otp.challengeId, code: otp.code })
      .expect(401);
  });

  it('locks a challenge after repeated incorrect codes', async () => {
    const otp = await challenge();
    const wrong = otp.code === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) {
      await request(app.getHttpServer())
        .post('/auth/verify')
        .set('Origin', 'http://127.0.0.1:3000')
        .send({ challengeId: otp.challengeId, code: wrong })
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/auth/verify')
      .set('Origin', 'http://127.0.0.1:3000')
      .send({ challengeId: otp.challengeId, code: otp.code })
      .expect(429);
  });
});
