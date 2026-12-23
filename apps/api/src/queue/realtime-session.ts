import { Injectable } from '@nestjs/common';
import type { ConsultationFormat } from '@oda/contracts/queue';

export interface RealtimeSessionProvider {
  create(
    consultationId: string,
    attempt: number,
    format: ConsultationFormat
  ): Promise<{ roomRef: string }>;
}
export const REALTIME_SESSION_PROVIDER = Symbol('REALTIME_SESSION_PROVIDER');
@Injectable()
export class FakeRealtimeProvider implements RealtimeSessionProvider {
  async create(consultationId: string, attempt: number, _format: ConsultationFormat) {
    return { roomRef: 'placeholder:' + consultationId + ':' + attempt };
  }
}
