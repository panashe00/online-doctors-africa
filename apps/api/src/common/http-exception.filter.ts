import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';

interface RequestWithId {
  id?: string;
}

interface ResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): ResponseLike;
  json(body: unknown): void;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    if (!(exception instanceof HttpException) || exception.getStatus() >= 500) {
      Sentry.captureException(exception);
    }
    const context = host.switchToHttp();
    const request = context.getRequest<RequestWithId>();
    const response = context.getResponse<ResponseLike>();
    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = exception instanceof HttpException ? exception.getResponse() : undefined;
    const bodyRecord =
      typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : undefined;
    const bodyMessage = bodyRecord?.message;
    const message =
      statusCode >= 500
        ? 'Internal server error'
        : typeof bodyMessage === 'string'
          ? bodyMessage
          : Array.isArray(bodyMessage)
            ? 'Request validation failed'
            : typeof body === 'string'
              ? body
              : 'Request failed';
    const code =
      typeof bodyRecord?.code === 'string'
        ? bodyRecord.code
        : exception instanceof HttpException
          ? 'HTTP_ERROR'
          : 'INTERNAL_SERVER_ERROR';
    const requestId = request.id ?? 'unknown';

    response.setHeader('x-request-id', requestId);
    response
      .status(statusCode)
      .json({ statusCode, code, message, requestId, timestamp: new Date().toISOString() });
  }
}
