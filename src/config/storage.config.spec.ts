import { LocalDisk, S3Disk } from '@nestjs/storage';
import type { StorageModuleOptions } from '@nestjs/storage';
import { storageOptions } from './storage.config.js';

const originalEnv = process.env;

const localDisk = (options: StorageModuleOptions, name: string): LocalDisk => {
  const disk = options.disks?.[name];
  if (!(disk instanceof LocalDisk)) {
    throw new Error(`expected a LocalDisk named "${name}"`);
  }
  return disk;
};

const s3Disk = (options: StorageModuleOptions, name: string): S3Disk => {
  const disk = options.disks?.[name];
  if (!(disk instanceof S3Disk)) {
    throw new Error(`expected an S3Disk named "${name}"`);
  }
  return disk;
};

const envKeys = [
  'NODE_ENV',
  'APP_URL',
  'STORAGE_DRIVER',
  'STORAGE_ROOT',
  'STORAGE_SIGNING_KEY',
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_PUBLIC_BUCKET',
  'S3_PRIVATE_BUCKET',
  'S3_PUBLIC_URL',
  'S3_FORCE_PATH_STYLE',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
] as const;

describe('storageConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a public and a private local disk', () => {
    const options = storageOptions();

    expect(options.default).toBe('private');
    expect(options.disks?.public).toBeInstanceOf(LocalDisk);
    expect(options.disks?.private).toBeInstanceOf(LocalDisk);
    expect(localDisk(options, 'public').root).toMatch(/storage[\\/]public$/);
    expect(localDisk(options, 'private').root).toMatch(/storage[\\/]private$/);
  });

  it('builds public and signed URLs from APP_URL', async () => {
    process.env.APP_URL = 'https://api.example.com/';

    const options = storageOptions();
    const publicDisk = localDisk(options, 'public');
    const privateDisk = localDisk(options, 'private');

    expect(publicDisk.url('avatars/1.png')).toBe(
      'https://api.example.com/storage/public/avatars/1.png',
    );
    await expect(privateDisk.signedUrl('invoices/1.pdf')).resolves.toMatch(
      /^https:\/\/api\.example\.com\/files\?/,
    );
  });

  it('honours a configured root and signing key', async () => {
    process.env.STORAGE_ROOT = 'var/files';
    process.env.STORAGE_SIGNING_KEY = 'a'.repeat(32);

    const privateDisk = localDisk(storageOptions(), 'private');

    expect(privateDisk.root).toMatch(/var[\\/]files[\\/]private$/);
    await expect(privateDisk.signedUrl('invoices/1.pdf')).resolves.toContain(
      'signature=',
    );
  });

  it('refuses to sign with a short key', () => {
    process.env.STORAGE_SIGNING_KEY = 'too-short';

    expect(() => storageOptions()).toThrow(
      'STORAGE_SIGNING_KEY must have at least 32 characters',
    );
  });

  it('requires a signing key on a local disk in production', () => {
    process.env.NODE_ENV = 'production';

    expect(() => storageOptions()).toThrow(
      'STORAGE_SIGNING_KEY is required when STORAGE_DRIVER is "local" in production',
    );
  });

  it('builds S3 disks for a public and a private bucket', () => {
    process.env.STORAGE_DRIVER = 's3';
    process.env.S3_REGION = 'eu-central-1';
    process.env.S3_PUBLIC_BUCKET = 'assets';
    process.env.S3_PRIVATE_BUCKET = 'private';
    process.env.S3_PUBLIC_URL = 'https://cdn.example.com';
    process.env.AWS_ACCESS_KEY_ID = 'key';
    process.env.AWS_SECRET_ACCESS_KEY = 'secret';

    const options = storageOptions();
    const publicDisk = s3Disk(options, 'public');
    const privateDisk = s3Disk(options, 'private');

    expect(publicDisk).toBeInstanceOf(S3Disk);
    expect(publicDisk.bucket).toBe('assets');
    expect(publicDisk.region).toBe('eu-central-1');
    expect(publicDisk.url('avatars/1.png')).toBe(
      'https://cdn.example.com/avatars/1.png',
    );
    expect(privateDisk.bucket).toBe('private');
  });

  it('fails when S3 is selected without its buckets', () => {
    process.env.STORAGE_DRIVER = 's3';
    process.env.AWS_ACCESS_KEY_ID = 'key';
    process.env.AWS_SECRET_ACCESS_KEY = 'secret';

    expect(() => storageOptions()).toThrow(
      'S3_PUBLIC_BUCKET is required when STORAGE_DRIVER is "s3"',
    );
  });

  it('rejects an unknown driver', () => {
    process.env.STORAGE_DRIVER = 'ftp';

    expect(() => storageOptions()).toThrow();
  });
});
