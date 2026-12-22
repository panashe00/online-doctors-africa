import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from './[...path]/route';

afterEach(() => vi.unstubAllGlobals());
it('proxies entity earnings with the current session cookie', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  const request = new NextRequest('http://127.0.0.1:3000/api/ledger/entity-earnings', {
    headers: { cookie: 'oda_access=session' },
  });
  const response = await GET(request, { params: Promise.resolve({ path: ['entity-earnings'] }) });
  expect(response.status).toBe(200);
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining('/ledger/entity-earnings'),
    expect.objectContaining({
      headers: expect.any(Headers),
    })
  );
  expect(fetch.mock.calls[0][1].headers.get('cookie')).toBe('oda_access=session');
});
it('proxies audited recipient reveals only from the configured origin', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const request = new NextRequest(origin + '/api/ledger/adjustment-recipient-reveal', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'idempotency-key': 'test-key' },
    body: JSON.stringify({ ownerId: '12345678-1234-1234-1234-123456789012' }),
  });
  const response = await POST(request, {
    params: Promise.resolve({ path: ['adjustment-recipient-reveal'] }),
  });
  expect(response.status).toBe(201);
  expect(fetch).toHaveBeenCalledOnce();
});
