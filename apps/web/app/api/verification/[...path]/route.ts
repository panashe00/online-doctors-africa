import { NextRequest, NextResponse } from 'next/server';

async function proxy(request: NextRequest, params: Promise<{ path: string[] }>) {
  const { path } = await params;
  const uuid = '[0-9a-fA-F-]{36}';
  const endpoint = path.join('/');
  const read = new RegExp('^(types|me|review|reviewed|notifications|submissions/' + uuid + '(/documents/' + uuid + ')?)$');
  const write = new RegExp('^(submissions|submissions/' + uuid + '/(draft|uploads|submit|approve|reject|request-info|permissions|reveal|documents/' + uuid + '/complete))$');
  if (!(request.method === 'GET' ? read : write).test(endpoint)) return new NextResponse(null, { status: 404 });
  const origin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  if (request.method === 'POST' && request.headers.get('origin') !== origin) return new NextResponse(null, { status: 403 });
  const headers = new Headers();
  for (const name of ['cookie', 'content-type', 'idempotency-key']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (request.method === 'POST') headers.set('origin', origin);
  try {
    const upstream = await fetch((process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000') + '/verification/' + endpoint, {
      method: request.method, headers, cache: 'no-store',
      body: request.method === 'POST' ? await request.text() : undefined,
    });
    return new NextResponse(upstream.body, { status: upstream.status, headers: {
      'content-type': upstream.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store',
    } });
  } catch {
    return NextResponse.json({ message: 'Service unavailable' }, { status: 503 });
  }
}
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) { return proxy(request, params); }
export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) { return proxy(request, params); }
