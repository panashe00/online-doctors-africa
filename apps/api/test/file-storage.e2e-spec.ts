import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { S3FileStorage } from '../src/verification/file-storage';

describe('S3 file storage contract', () => {
  const aws = process.env.S3_CONTRACT_AWS === '1';
  if (aws && (!process.env.S3_BUCKET || !process.env.AWS_REGION)) {
    throw new Error('S3_BUCKET and AWS_REGION are required for the staging contract');
  }
  const storage = new S3FileStorage(
    new ConfigService(
      aws
        ? {
            NODE_ENV: 'production',
            S3_BUCKET: process.env.S3_BUCKET,
            AWS_REGION: process.env.AWS_REGION,
          }
        : {
            NODE_ENV: 'test',
            S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://localhost:8333',
            S3_BUCKET: process.env.S3_BUCKET ?? 'oda-local',
            AWS_REGION: process.env.AWS_REGION ?? 'us-east-1',
          }
    )
  );
  it('uploads and downloads the sealed object using signed URLs', async () => {
    const key = 'contract/' + randomUUID();
    const body = Buffer.from('%PDF-1.4 contract');
    const ticket = await storage.upload(key, 'application/pdf', body.length);
    const result = await fetch(ticket.url, { method: 'PUT', headers: ticket.headers, body });
    expect(result.ok).toBe(true);
    const metadata = await storage.inspect(key);
    expect(metadata).toMatchObject({ size: body.length, contentType: 'application/pdf' });
    const sealed = 'contract-sealed/' + randomUUID();
    await storage.seal(key, sealed, metadata.etag);
    const response = await fetch(await storage.download(sealed));
    expect(response.ok).toBe(true);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(body);
  });
  it('rejects uploads with a different size or content type', async () => {
    const ticket = await storage.upload('contract/' + randomUUID(), 'application/pdf', 4);
    const wrongSize = await fetch(ticket.url, {
      method: 'PUT',
      headers: ticket.headers,
      body: '12345',
    });
    expect(wrongSize.ok).toBe(false);
    const wrongType = await fetch(ticket.url, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/plain' },
      body: '1234',
    });
    expect(wrongType.ok).toBe(false);
  });
});
