import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CopyObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const FILE_STORAGE = Symbol('FILE_STORAGE');
export interface FileStorage {
  upload(
    key: string,
    contentType: string,
    size: number
  ): Promise<{ url: string; headers: Record<string, string> }>;
  inspect(
    key: string
  ): Promise<{ size: number | undefined; contentType: string | undefined; etag?: string }>;
  seal(key: string, destination: string, etag?: string): Promise<void>;
  download(key: string): Promise<string>;
}
@Injectable()
export class S3FileStorage implements FileStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  constructor(@Inject(ConfigService) config: ConfigService) {
    const endpoint = config.get<string>('S3_ENDPOINT');
    const production = config.get<string>('NODE_ENV') === 'production';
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
  async upload(key: string, contentType: string, size: number) {
    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: size,
      }),
      { expiresIn: 300, signableHeaders: new Set(['content-type', 'content-length']) }
    );
    return { url, headers: { 'Content-Type': contentType } };
  }
  async inspect(key: string) {
    const result = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
    return { size: result.ContentLength, contentType: result.ContentType, etag: result.ETag };
  }
  async seal(key: string, destination: string, etag?: string) {
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        Key: destination,
        CopySource: encodeURIComponent(this.bucket + '/' + key),
        CopySourceIfMatch: etag,
      })
    );
  }
  download(key: string) {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: 120,
    });
  }
}
