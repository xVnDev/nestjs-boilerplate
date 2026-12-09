import { registerAs } from '@nestjs/config';
import { LocalDisk, S3Disk } from '@nestjs/storage';
import type { StorageModuleOptions } from '@nestjs/storage';
import { join } from 'node:path';
import { z } from 'zod';

/** Printed in the README: development links only, never a production secret. */
const DEVELOPMENT_SIGNING_KEY = 'development-only-storage-signing-key';

const appUrl = () => {
  const url = process.env.APP_URL || 'http://localhost:3000';
  // Strip trailing slashes without a backtracking regex, so base URLs join cleanly.
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
};

/**
 * The local disks' signing key.
 *
 * Without a configured key, development signs private URLs with a known constant
 * so the app boots; production refuses to start, because anyone holding that
 * constant could forge a link to any file.
 */
const signingKey = () => {
  const key = process.env.STORAGE_SIGNING_KEY;
  if (key) {
    if (key.length < 32) {
      throw new Error('STORAGE_SIGNING_KEY must have at least 32 characters');
    }
    return key;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'STORAGE_SIGNING_KEY is required when STORAGE_DRIVER is "local" in production',
    );
  }
  return DEVELOPMENT_SIGNING_KEY;
};

const requiredBucket = (name: string, value: string | undefined) => {
  if (!value) {
    throw new Error(`${name} is required when STORAGE_DRIVER is "s3"`);
  }
  return value;
};

const localDisks = (): StorageModuleOptions => {
  const root = process.env.STORAGE_ROOT || 'storage';
  const url = appUrl();

  return {
    default: 'private',
    disks: {
      // Anyone may read these files: a public bucket or a CDN in production.
      public: new LocalDisk({
        root: join(root, 'public'),
        publicUrl: `${url}/storage/public`,
      }),
      // Only reachable through signed URLs, served by the `/files` route.
      private: new LocalDisk({
        root: join(root, 'private'),
        signedUrls: { baseUrl: `${url}/files`, keys: [signingKey()] },
      }),
    },
  };
};

const s3Disks = (): StorageModuleOptions => {
  const region = process.env.S3_REGION || 'us-east-1';
  const endpoint = process.env.S3_ENDPOINT;
  const publicUrl = process.env.S3_PUBLIC_URL;
  const forcePathStyle = z
    .stringbool()
    .default(false)
    .parse(process.env.S3_FORCE_PATH_STYLE);

  const shared = {
    region,
    forcePathStyle,
    ...(endpoint && { endpoint }),
  };

  return {
    default: 'private',
    disks: {
      public: new S3Disk({
        ...shared,
        bucket: requiredBucket(
          'S3_PUBLIC_BUCKET',
          process.env.S3_PUBLIC_BUCKET,
        ),
        ...(publicUrl && { publicUrl }),
      }),
      private: new S3Disk({
        ...shared,
        bucket: requiredBucket(
          'S3_PRIVATE_BUCKET',
          process.env.S3_PRIVATE_BUCKET,
        ),
      }),
    },
  };
};

/**
 * File storage behind one API: `StorageDisk` resolves to the `private` default,
 * `@InjectDisk('public')` gets the public disk and `Storage.disk(name)` picks at
 * runtime.
 *
 * `local` keeps files under `STORAGE_ROOT`, for development and tests; `s3`
 * reaches AWS S3, Cloudflare R2, MinIO or any S3-compatible store with the
 * `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_SESSION_TOKEN`
 * credentials. Keys signed for the private disk are HMAC-SHA256 URLs that the
 * app serves from `APP_URL/files` with `serveSignedUrl()`.
 *
 * @see https://docs.nestjs.com/application/file-storage
 */
export const storageOptions = (): StorageModuleOptions => {
  const driver = z
    .enum(['local', 's3'])
    .default('local')
    .parse(process.env.STORAGE_DRIVER);

  return driver === 's3' ? s3Disks() : localDisks();
};

export const storageConfig = registerAs('storage', storageOptions);
