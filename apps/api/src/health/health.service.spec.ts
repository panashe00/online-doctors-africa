import { HealthService } from './health.service';

describe('HealthService', () => {
  it('reports healthy when Postgres and Redis respond', async () => {
    const database = { $queryRaw: jest.fn().mockResolvedValue([{ value: 1 }]) };
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const service = new HealthService(database as never, redis as never);

    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      checks: { database: 'ok', redis: 'ok' },
    });
  });

  it('reports an unhealthy dependency without exposing its error', async () => {
    const database = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('private connection detail')),
    };
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const service = new HealthService(database as never, redis as never);

    await expect(service.check()).resolves.toEqual({
      status: 'error',
      checks: { database: 'error', redis: 'ok' },
    });
  });
});
