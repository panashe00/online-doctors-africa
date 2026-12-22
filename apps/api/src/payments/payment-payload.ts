import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class PaymentPayload {
  private readonly key: Buffer;
  constructor(@Inject(ConfigService) config: ConfigService) {
    this.key = createHash('sha256')
      .update('oda:webhook:v1:')
      .update(config.getOrThrow<string>('AUTH_SECRET'))
      .digest();
  }
  encrypt(raw: Buffer): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
  }
}
