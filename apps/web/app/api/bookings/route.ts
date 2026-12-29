import { NextRequest } from 'next/server';
import { GET as proxyGet, POST as proxyPost } from './[...path]/route';

const rootContext = { params: Promise.resolve({ path: [] as string[] }) };
export function GET(request: NextRequest) { return proxyGet(request, rootContext); }
export function POST(request: NextRequest) { return proxyPost(request, rootContext); }
