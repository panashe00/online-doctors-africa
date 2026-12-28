import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

@Injectable()
export class EhrObjectStore {
  private readonly client: S3Client;
  private readonly bucket: string;
  constructor(config: ConfigService) {
    const endpoint = config.get<string>('S3_ENDPOINT');
    const production = config.get('NODE_ENV') === 'production';
    this.bucket = config.get<string>('S3_BUCKET') ?? 'oda-local';
    this.client = new S3Client({
      region: config.get<string>('AWS_REGION') ?? 'us-east-1',
      ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
      ...(endpoint && !production
        ? { credentials: { accessKeyId: 'local', secretAccessKey: 'local' } }
        : {}),
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  async put(key: string, ciphertext: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: ciphertext,
        ContentType: 'application/octet-stream',
      })
    );
  }
  async get(key: string) {
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body) throw new Error('Object unavailable');
    return result.Body.transformToString();
  }
  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
