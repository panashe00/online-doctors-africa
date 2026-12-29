import { validateEnvironment } from './env.schema';

describe('Stage 10 production policy configuration', () => {
  const validProduction = {
    NODE_ENV: 'production',
    AUTH_SECRET: 'a'.repeat(48),
    WEB_ORIGIN: 'https://stage.example.test',
    WEB_ALLOWED_ORIGINS: 'https://stage.example.test',
    SENTRY_DSN: 'https://public@example.ingest.sentry.io/1',
    OTEL_EXPORTER_OTLP_ENDPOINT: 'https://otel.example.test',
    CONSENT_NOTICE_TEXT: 'Synthetic reviewed notice',
    CONSENT_NOTICE_VERSION: 'test-1',
    MINOR_CONSENT_POLICY: 'counsel-configured',
    HOSTING_REGION: 'af-south-1',
    PRIVACY_RETENTION_CONFIG_JSON: '{"clinical_records":365,"audit":2555}',
  };

  it('accepts explicit configured production policy values', () => {
    expect(validateEnvironment(validProduction)).toMatchObject({
      HOSTING_REGION: 'af-south-1',
      MINOR_CONSENT_POLICY: 'counsel-configured',
      CONSENT_NOTICE_VERSION: 'test-1',
    });
  });

  it('rejects missing policy and telemetry settings in production', () => {
    expect(() => validateEnvironment({ ...validProduction, PRIVACY_RETENTION_CONFIG_JSON: '{}' }))
      .toThrow('PRIVACY_RETENTION_CONFIG_JSON must contain approved production retention periods');
    expect(() => validateEnvironment({ ...validProduction, CONSENT_NOTICE_TEXT: '' }))
      .toThrow('CONSENT_NOTICE_TEXT is required in production');
  });

  it('rejects malformed or non-positive retention periods', () => {
    expect(() => validateEnvironment({ PRIVACY_RETENTION_CONFIG_JSON: 'not-json' }))
      .toThrow('PRIVACY_RETENTION_CONFIG_JSON must map data categories to positive integer day counts');
    expect(() => validateEnvironment({ PRIVACY_RETENTION_CONFIG_JSON: '{"clinical_records":0}' }))
      .toThrow('PRIVACY_RETENTION_CONFIG_JSON must map data categories to positive integer day counts');
  });
});
