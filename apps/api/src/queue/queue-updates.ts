import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { QueueUpdate } from '@oda/contracts/queue';

@Injectable()
export class QueueUpdates {
  readonly events = new EventEmitter();
  publish(doctorId: string) {
    const update: QueueUpdate = { doctorId, revision: randomUUID() };
    this.events.emit('updated', update);
  }
}
