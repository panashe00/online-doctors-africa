import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export const FIELD_CIPHER = Symbol('FIELD_CIPHER');
export interface FieldCipher {
  encrypt(value: string, context: string): string;
  decrypt(value: string, context: string): string;
}

type Sealed = { iv: string; tag: string; data: string };
type Envelope = Sealed & { version: 1; wrapped: Sealed };

function seal(value: Buffer, key: Buffer, context: string): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(value), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function open(value: Sealed, key: Buffer, context: string): Buffer {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64'));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(value.data, 'base64')), decipher.final()]);
}

export class LocalFieldCipher implements FieldCipher {
  private readonly key: Buffer;
  constructor(key: Buffer) {
    if (key.length !== 32) throw new Error('Field key must be 32 bytes');
    this.key = Buffer.from(key);
  }
  encrypt(value: string, context: string): string {
    const dataKey = randomBytes(32);
    try {
      const envelope: Envelope = {
        version: 1,
        ...seal(Buffer.from(value), dataKey, context),
        wrapped: seal(dataKey, this.key, 'key:' + context),
      };
      return JSON.stringify(envelope);
    } finally {
      dataKey.fill(0);
    }
  }
  decrypt(value: string, context: string): string {
    const envelope = JSON.parse(value) as Envelope;
    if (envelope.version !== 1) throw new Error('Unsupported field envelope');
    const dataKey = open(envelope.wrapped, this.key, 'key:' + context);
    try {
      return open(envelope, dataKey, context).toString('utf8');
    } finally {
      dataKey.fill(0);
    }
  }
}
