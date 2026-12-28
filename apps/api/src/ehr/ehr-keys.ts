import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac } from 'node:crypto';
import { LocalFieldCipher } from './field-cipher';

@Injectable()
export class EhrKeys {
  readonly cipher: LocalFieldCipher;
  private readonly fingerprintKey: Buffer;
  constructor(config: ConfigService) {
    const configured = config.get<string>('EHR_FIELD_KEY');
    if (!configured && config.get('NODE_ENV') === 'production')
      throw new Error('EHR_FIELD_KEY is required in production');
    const key = configured
      ? Buffer.from(configured, 'base64')
      : createHash('sha256').update('oda-local-ehr-development-key-only').digest();
    if (key.length !== 32) throw new Error('EHR_FIELD_KEY must encode 32 bytes');
    this.cipher = new LocalFieldCipher(key);
    this.fingerprintKey = createHmac('sha256', key).update('oda:ehr:idempotency:v1').digest();
    key.fill(0);
  }
  fingerprint(input: unknown) {
    return createHmac('sha256', this.fingerprintKey).update(JSON.stringify(input)).digest('hex');
  }
}
