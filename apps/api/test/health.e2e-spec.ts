import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createApp } from '../src/main';

describe('GET /health (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const created = await createApp();
    app = created.app;
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('checks real Postgres and Redis connections', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.body).toEqual({
      status: 'ok',
      checks: { database: 'ok', redis: 'ok' },
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('has PostGIS and pgcrypto enabled by the first migration', async () => {
    const prisma = app.get(PrismaService);
    const rows = await prisma.$queryRaw<Array<{ postgis: string; pgcrypto: boolean }>>`
      SELECT postgis_full_version() AS postgis,
        EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') AS pgcrypto
    `;

    expect(rows[0]?.postgis).toContain('POSTGIS');
    expect(rows[0]?.pgcrypto).toBe(true);
  });

  it('returns the standard error envelope for unknown routes', async () => {
    const response = await request(app.getHttpServer()).get('/not-found').expect(404);

    expect(response.body).toEqual(
      expect.objectContaining({
        statusCode: 404,
        code: 'HTTP_ERROR',
        message: expect.any(String),
        requestId: expect.any(String),
        timestamp: expect.any(String),
      })
    );
    expect(response.headers['x-request-id']).toBe(response.body.requestId);
  });

  it('serves the OpenAPI UI document', async () => {
    await request(app.getHttpServer()).get('/docs-json').expect(200);
  });
});
