import { createApiClient } from '@oda/contracts';
import type { paths } from '@oda/contracts';

export const authApi = createApiClient('/api');
export type Session =
  paths['/auth/session']['get']['responses'][200]['content']['application/json'];
export type Context = Session['activeContext'];
