import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { queueEventNames, type QueueUpdate } from '@oda/contracts/queue';
import { type Server, type Socket } from 'socket.io';
import { IdentityRepository } from '../identity/identity.repository';
import { cookieValue } from '../identity/session-auth.guard';
import { TokenService, type AuthPrincipal } from '../identity/token.service';
import { QueueService } from './queue.service';
import { QueueUpdates } from './queue-updates';

@Injectable()
@WebSocketGateway({ namespace: '/queue', cors: { origin: process.env.WEB_ALLOWED_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean) ?? process.env.WEB_ORIGIN ?? 'http://localhost:3000', credentials: true } })
export class QueueGateway implements OnGatewayInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private readonly listener = (event: QueueUpdate) =>
    this.server?.to('doctor:' + event.doctorId).emit(queueEventNames.update, event);
  constructor(
    private readonly tokens: TokenService,
    private readonly identity: IdentityRepository,
    private readonly queue: QueueService,
    private readonly updates: QueueUpdates,
    private readonly config: ConfigService
  ) {}
  afterInit(server: Server) {
    server.use((socket, next) => {
      void (async () => {
        const origin = socket.handshake.headers.origin;
        const allowedOrigins = (this.config.get<string>('WEB_ALLOWED_ORIGINS') || this.config.getOrThrow<string>('WEB_ORIGIN'))
          .split(',').map((entry) => entry.trim()).filter(Boolean);
        if (!origin || !allowedOrigins.includes(origin))
          return next(new Error('Unauthorized'));
        const principal = this.tokens.verify(
          cookieValue(
            { headers: { cookie: socket.handshake.headers.cookie }, method: 'GET' },
            'oda_access'
          ) ?? ''
        );
        if (!principal || !(await this.identity.isActive(principal)))
          return next(new Error('Unauthorized'));
        socket.data.principal = principal;
        next();
      })().catch(() => next(new Error('Unauthorized')));
    });
    this.updates.events.on('updated', this.listener);
  }
  @SubscribeMessage(queueEventNames.subscribe)
  async subscribe(@ConnectedSocket() socket: Socket, @MessageBody() body: { doctorId?: unknown }) {
    const principal = socket.data.principal as AuthPrincipal | undefined;
    if (
      !principal ||
      typeof body?.doctorId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.doctorId) ||
      !(await this.identity.isActive(principal)) ||
      !(await this.queue.canRead(principal, body.doctorId))
    )
      return { ok: false };
    await socket.join('doctor:' + body.doctorId);
    return { ok: true };
  }
  onModuleDestroy() {
    this.updates.events.off('updated', this.listener);
  }
}
