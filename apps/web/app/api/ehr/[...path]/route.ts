import { NextRequest, NextResponse } from 'next/server';

async function proxy(request: NextRequest, params: Promise<{ path: string[] }>) {
  const endpoint = (await params).path.join('/');
  const uuid = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
  const read = new RegExp(
    '^(records|assigned|treating|formulary|encounters/' +
      uuid +
      '(/vitals|/attachments/' +
      uuid +
      '|/prescriptions/' +
      uuid +
      '/pdf)?)$'
  );
  const write = new RegExp(
    '^(encounters|encounters/' +
      uuid +
      '/(notes|vitals|prescriptions|attachments|nurse-grants|nurse-grants/revoke))$'
  );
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
  if (Number(request.headers.get('content-length') ?? 0) > 5_500_000)
    return new NextResponse(null, { status: 413 });
  const query =
    endpoint === 'formulary'
      ? '?q=' + encodeURIComponent((request.nextUrl.searchParams.get('q') ?? '').slice(0, 100))
      : '';
  try {
    const upstream = await fetch(
      (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000') +
        '/ehr/' +
        endpoint +
        query,
      {
        method: request.method,
        headers,
        cache: 'no-store',
        body: request.method === 'POST' ? await request.arrayBuffer() : undefined,
      }
    );
    const responseHeaders = new Headers({
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
      'cache-control': 'no-store',
    });
    const disposition = upstream.headers.get('content-disposition');
    if (disposition) responseHeaders.set('content-disposition', disposition);
    return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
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
