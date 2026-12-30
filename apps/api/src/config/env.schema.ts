import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url().default('postgresql://oda:oda@localhost:5432/oda?schema=public'),
  DATABASE_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(50).default(5),
  DATABASE_POOL_TIMEOUT_SECONDS: z.coerce.number().int().min(1).max(120).default(10),
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
  S3_BUCKET: z.string().min(1).default('oda-local'),
  S3_ENDPOINT: z.string().url().optional(),
  AWS_REGION: z.string().min(1).default('af-south-1'),
  WEB_ALLOWED_ORIGINS: z.string().default(''),
  SECURITY_BODY_LIMIT: z.string().regex(/^\d+(kb|mb)$/i).default('1mb'),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().positive().max(3_600_000).default(60_000),
  RATE_LIMIT_LIMIT: z.coerce.number().int().positive().max(10_000).default(100),
  AUTH_RATE_LIMIT_LIMIT: z.coerce.number().int().positive().max(1_000).default(5),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
  OTEL_SERVICE_NAME: z.string().min(1).default('oda-api'),
  SENTRY_DSN: z.string().url().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
  PRIVACY_RETENTION_CONFIG_JSON: z.string().default('{}'),
  CONSENT_NOTICE_TEXT: z.string().default(''),
  CONSENT_NOTICE_VERSION: z.string().min(1).default('unapproved-development'),
  MINOR_CONSENT_POLICY: z.enum(['disabled', 'guardian-required', 'counsel-configured']).default('disabled'),
  HOSTING_REGION: z.string().min(1).default('local'),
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
  const origins = result.data.WEB_ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);
  for (const origin of origins) {
    if (!z.string().url().safeParse(origin).success) throw new Error('WEB_ALLOWED_ORIGINS must be a comma-separated list of URLs');
  }
  try {
    const retention = JSON.parse(result.data.PRIVACY_RETENTION_CONFIG_JSON) as unknown;
    if (typeof retention !== 'object' || retention === null || Array.isArray(retention)) throw new Error();
    for (const value of Object.values(retention)) {
      if (!Number.isSafeInteger(value) || Number(value) < 1) throw new Error();
    }
  } catch {
    throw new Error('PRIVACY_RETENTION_CONFIG_JSON must map data categories to positive integer day counts');
  }
  if (result.data.NODE_ENV === 'production') {
    if (!result.data.SENTRY_DSN) throw new Error('SENTRY_DSN is required in production');
    if (!result.data.OTEL_EXPORTER_OTLP_ENDPOINT) throw new Error('OTEL_EXPORTER_OTLP_ENDPOINT is required in production');
    if (!origins.length && result.data.WEB_ORIGIN.includes('localhost')) throw new Error('A production web origin is required');
    if (!result.data.CONSENT_NOTICE_TEXT.trim()) throw new Error('CONSENT_NOTICE_TEXT is required in production');
    if (result.data.CONSENT_NOTICE_VERSION === 'unapproved-development') throw new Error('An explicit consent notice version is required in production');
    if (result.data.HOSTING_REGION === 'local') throw new Error('HOSTING_REGION is required in production');
    if (result.data.HOSTING_REGION !== result.data.AWS_REGION) throw new Error('HOSTING_REGION must match AWS_REGION');
    if (origins.some((origin) => !origin.startsWith('https://'))) throw new Error('Production web origins must use HTTPS');
    if (Object.keys(JSON.parse(result.data.PRIVACY_RETENTION_CONFIG_JSON) as object).length === 0) {
      throw new Error('PRIVACY_RETENTION_CONFIG_JSON must contain approved production retention periods');
    }
  }
  return result.data;
}
