import { NextRequest, NextResponse } from 'next/server';

async function proxy(request: NextRequest, params: Promise<{ path: string[] }>) {
  const endpoint = (await params).path.join('/');
  const read = /^(mine|admin|doctors\/[0-9a-fA-F-]{36}|entries\/[0-9a-fA-F-]{36})$/;
  const write = /^(join|entries\/[0-9a-fA-F-]{36}\/(accept|start|complete|cancel))$/;
  if (!(request.method === 'GET' ? read : write).test(endpoint))
    return new NextResponse(null, { status: 404 });
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  if (request.method === 'POST' && request.headers.get('origin') !== origin)
    return new NextResponse(null, { status: 403 });
  const headers = new Headers();
  for (const name of ['cookie', 'content-type', 'idempotency-key']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (request.method === 'POST') headers.set('origin', origin);
  try {
    const upstream = await fetch(
      (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000') + '/queue/' + endpoint,
      {
        method: request.method,
        headers,
        cache: 'no-store',
        body: request.method === 'POST' ? await request.text() : undefined,
      }
    );
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ message: 'Service unavailable' }, { status: 503 });
  }
}
type Context = { params: Promise<{ path: string[] }> };
export function GET(request: NextRequest, { params }: Context) {
  return proxy(request, params);
}
export function POST(request: NextRequest, { params }: Context) {
  return proxy(request, params);
}
