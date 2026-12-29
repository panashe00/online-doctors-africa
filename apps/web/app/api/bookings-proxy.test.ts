import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from './bookings/[...path]/route';
import { POST as postRoot } from './bookings/route';

afterEach(() => vi.unstubAllGlobals());
it('forwards a booking write with its session and idempotency key', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 })); vi.stubGlobal('fetch', fetch);
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const request = new NextRequest(origin + '/api/bookings', { method: 'POST', headers: { origin, cookie: 'oda_access=session', 'idempotency-key': 'booking-test-key' }, body: '{}' });
  expect((await POST(request, { params: Promise.resolve({ path: [] }) })).status).toBe(201);
  const headers = fetch.mock.calls[0][1].headers as Headers;
  expect(headers.get('cookie')).toBe('oda_access=session'); expect(headers.get('idempotency-key')).toBe('booking-test-key');
});
it('forwards a booking request on the collection root', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 })); vi.stubGlobal('fetch', fetch);
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const request = new NextRequest(origin + '/api/bookings', { method: 'POST', headers: { origin, cookie: 'oda_access=session', 'idempotency-key': 'booking-root-key' }, body: '{}' });
  expect((await postRoot(request)).status).toBe(201);
});
it('blocks cross-origin writes and unapproved booking paths', async () => {
  const request = new NextRequest('http://127.0.0.1:3000/api/bookings', { method: 'POST', headers: { origin: 'https://example.test' } });
  expect((await POST(request, { params: Promise.resolve({ path: [] }) })).status).toBe(403);
  expect((await GET(request, { params: Promise.resolve({ path: ['anything'] }) })).status).toBe(404);
});
