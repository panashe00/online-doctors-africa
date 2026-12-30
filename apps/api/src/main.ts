import 'reflect-metadata';
import './instrumentation';
import * as Sentry from '@sentry/nestjs';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import helmet from 'helmet';
import { json, urlencoded } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { validateEnvironment } from './config/env.schema';
import { trace, SpanStatusCode } from '@opentelemetry/api';

const runtimeEnv = validateEnvironment(process.env);
if (runtimeEnv.NODE_ENV !== 'test') Sentry.init({
  dsn: runtimeEnv.SENTRY_DSN,
  tracesSampleRate: runtimeEnv.SENTRY_TRACES_SAMPLE_RATE,
  beforeSend(event) {
    event.request = undefined;
    event.user = undefined;
    event.extra = undefined;
    event.contexts = undefined;
    event.breadcrumbs = undefined;
    event.message = 'Server error';
    for (const exception of event.exception?.values ?? []) {
      exception.value = '[redacted]';
      for (const frame of exception.stacktrace?.frames ?? []) {
        delete frame.vars;
        delete frame.context_line;
        delete frame.pre_context;
        delete frame.post_context;
      }
    }
    return event;
  },
});

export async function createApp() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, bodyParser: false });
  const config = app.get(ConfigService);
  const origins = (config.get<string>('WEB_ALLOWED_ORIGINS') || config.getOrThrow<string>('WEB_ORIGIN'))
    .split(',').map((origin) => origin.trim()).filter(Boolean);
  app.use(helmet());
  const tracer = trace.getTracer(config.get<string>('OTEL_SERVICE_NAME') ?? 'oda-api');
  app.use((request: { method: string }, response: { statusCode: number; on: (event: string, listener: () => void) => void }, next: () => void) => {
    tracer.startActiveSpan('http.server.request', (span) => {
      span.setAttribute('http.request.method', request.method);
      response.on('finish', () => {
        span.setAttribute('http.response.status_code', response.statusCode);
        if (response.statusCode >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        span.end();
      });
      next();
    });
  });
  app.use(json({
    limit: config.get<string>('SECURITY_BODY_LIMIT') ?? '1mb',
    verify: (request, _response, body) => { (request as typeof request & { rawBody?: Buffer }).rawBody = Buffer.from(body); },
  }));
  app.use(urlencoded({ extended: true, limit: config.get<string>('SECURITY_BODY_LIMIT') ?? '1mb' }));
  app.use((error: { type?: string }, request: Request, response: Response, next: NextFunction) => {
    if (error.type !== 'entity.too.large' && error.type !== 'entity.parse.failed') return next(error);
    const incomingId = request.headers['x-request-id'];
    const requestId = typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(incomingId)
      ? incomingId
      : randomUUID();
    const statusCode = error.type === 'entity.too.large' ? 413 : 400;
    response.setHeader('x-request-id', requestId);
    response.status(statusCode).json({
      statusCode,
      code: statusCode === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON',
      message: statusCode === 413 ? 'Request payload exceeds the configured limit' : 'Invalid JSON payload',
      requestId,
      timestamp: new Date().toISOString(),
    });
  });
  app.useLogger(app.get(Logger));
  app.enableCors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Idempotency-Key', 'X-Request-Id'] });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  let document: ReturnType<typeof SwaggerModule.createDocument> | undefined;
  if (config.get<string>('NODE_ENV') !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Online Doctors Africa API')
      .setDescription('Healthcare marketplace API')
      .setVersion('0.1.0')
      .build();
    document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }
  return { app, document };
}

async function bootstrap() {
  const { app } = await createApp();
  const config = app.get(ConfigService);
  await app.listen(config.getOrThrow<number>('PORT'), '0.0.0.0');
}

if (require.main === module) void bootstrap();
