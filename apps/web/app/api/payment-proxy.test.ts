import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from './payments/[...path]/route';

afterEach(() => vi.unstubAllGlobals());
it('forwards a top-up with its idempotency key and session', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const request = new NextRequest(origin + '/api/payments/top-ups', {
    method: 'POST',
    headers: { origin, cookie: 'oda_access=session', 'idempotency-key': 'test-key' },
    body: '{}',
  });
  expect((await POST(request, { params: Promise.resolve({ path: ['top-ups'] }) })).status).toBe(
    201
  );
  const headers = fetch.mock.calls[0][1].headers as Headers;
  expect(headers.get('idempotency-key')).toBe('test-key');
  expect(headers.get('cookie')).toBe('oda_access=session');
});
it('rejects cross-origin writes and webhook proxying', async () => {
  const request = new NextRequest('http://127.0.0.1:3000/api/payments/top-ups', {
    method: 'POST',
    headers: { origin: 'https://example.test' },
  });
  expect((await POST(request, { params: Promise.resolve({ path: ['top-ups'] }) })).status).toBe(
    403
  );
  expect(
    (await GET(request, { params: Promise.resolve({ path: ['webhooks', 'fake'] }) })).status
  ).toBe(404);
});
