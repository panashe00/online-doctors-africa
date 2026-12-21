import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().default('postgresql://oda:oda@localhost:5432/oda?schema=public'),
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
  S3_BUCKET: z.string().min(1).default('oda-local'),
  S3_ENDPOINT: z.string().url().optional(),
  AWS_REGION: z.string().min(1).default('us-east-1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  AUTH_SECRET: z.string().min(32).default('local-development-only-secret-change-me-0001'),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
});

export function validateEnvironment(input: Record<string, unknown>) {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration: ${z.treeifyError(result.error).errors.join('; ')}`
    );
  }
  if (
    result.data.NODE_ENV === 'production' &&
    (!input.AUTH_SECRET || result.data.AUTH_SECRET.startsWith('local-development-only'))
  ) {
    throw new Error('A unique AUTH_SECRET is required in production');
  }
  return result.data;
}
