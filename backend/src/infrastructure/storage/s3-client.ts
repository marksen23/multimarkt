import { S3Client } from '@aws-sdk/client-s3';

export interface S3ClientOptions {
  region?: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * Gleicher Client für Fotos und für Sicherungen. Ein gesetzter Endpoint
 * (Cloudflare R2, MinIO, …) braucht Path-Style. Ohne Endpoint bleibt das
 * AWS-Verhalten.
 */
export function createS3Client(options: S3ClientOptions): S3Client {
  const endpoint = options.endpoint?.trim() || undefined;
  return new S3Client({
    region: options.region?.trim() || 'auto',
    endpoint,
    forcePathStyle: Boolean(endpoint),
    credentials: {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
    },
  });
}
