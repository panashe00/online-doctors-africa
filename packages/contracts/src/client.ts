import createClient from 'openapi-fetch';
import type { paths } from './generated/paths';

export function createApiClient(baseUrl: string) {
  return createClient<paths>({ baseUrl, fetch: (...args) => globalThis.fetch(...args) });
}

export type ApiClient = ReturnType<typeof createApiClient>;
