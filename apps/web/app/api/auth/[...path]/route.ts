import { NextRequest, NextResponse } from 'next/server';

const allowed = new Set(['otp', 'verify', 'refresh', 'session', 'switch-context', 'logout']);

async function proxy(request: NextRequest, params: Promise<{ path: string[] }>) {
  const { path } = await params;
  const endpoint = path.join('/');
  if (path.length !== 1 || !allowed.has(endpoint)) return new NextResponse(null, { status: 404 });
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  if (request.method === 'POST' && request.headers.get('origin') !== origin) {
    return new NextResponse(null, { status: 403 });
  }
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000';
  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  if (request.method === 'POST') {
    headers.set('origin', origin);
    headers.set('content-type', 'application/json');
  }
  try {
    const upstream = await fetch(`${base}/auth/${endpoint}`, {
      method: request.method,
      headers,
      cache: 'no-store',
      body: request.method === 'POST' ? await request.text() : undefined,
    });
    if (
      endpoint === 'session' &&
      request.method === 'GET' &&
      upstream.status === 401 &&
      cookie?.includes('oda_refresh=')
    ) {
      const refreshed = await fetch(`${base}/auth/refresh`, {
        method: 'POST',
        headers: { cookie, origin },
        cache: 'no-store',
      });
      return forward(refreshed);
    }
    return forward(upstream);
  } catch {
    return NextResponse.json({ message: 'Service unavailable' }, { status: 503 });
  }
}

function forward(upstream: Response) {
  const headers = new Headers({ 'cache-control': 'no-store' });
  const contentType = upstream.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  for (const cookie of upstream.headers.getSetCookie()) headers.append('set-cookie', cookie);
  return new NextResponse(upstream.body, { status: upstream.status, headers });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxy(request, params);
}
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxy(request, params);
}
