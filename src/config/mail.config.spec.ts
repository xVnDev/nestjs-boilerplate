import {
  FileMailTransport,
  FileTemplateEngine,
  LogMailTransport,
  ResendTransport,
  SmtpTransport,
} from '@nestjs/mail';
import { mailOptions } from './mail.config.js';

const originalEnv = process.env;

const envKeys = [
  'NODE_ENV',
  'MAIL_TRANSPORT',
  'MAIL_FROM',
  'MAIL_DIRECTORY',
  'SMTP_URL',
  'RESEND_API_KEY',
  'MAIL_RETRY_ENABLED',
  'MAIL_RETRY_ATTEMPTS',
  'MAIL_RETRY_DELAY_MS',
  'MAIL_RETRY_MAX_DELAY_MS',
] as const;

describe('mailConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to writing .eml files with a retrying policy', () => {
    const options = mailOptions();

    expect(options.transport).toBeInstanceOf(FileMailTransport);
    expect(options.templates).toBeInstanceOf(FileTemplateEngine);
    expect(options.from).toBe('nestjs-boilerplate <no-reply@example.com>');
    expect(options.retry).toEqual({
      attempts: 3,
      backoff: { delay: 1_000, maxDelay: 30_000 },
    });
  });

  it('reads the default sender from the environment', () => {
    process.env.MAIL_FROM = 'Orders <orders@example.com>';

    expect(mailOptions().from).toBe('Orders <orders@example.com>');
  });

  it('builds an SMTP transport from its URL', () => {
    process.env.MAIL_TRANSPORT = 'smtp';
    process.env.SMTP_URL = 'smtp://user:pass@smtp.example.com:587';

    expect(mailOptions().transport).toBeInstanceOf(SmtpTransport);
  });

  it('fails when SMTP is selected without a URL', () => {
    process.env.MAIL_TRANSPORT = 'smtp';

    expect(() => mailOptions()).toThrow(
      'SMTP_URL is required when MAIL_TRANSPORT is "smtp"',
    );
  });

  it('builds a Resend transport from its API key', () => {
    process.env.MAIL_TRANSPORT = 'resend';
    process.env.RESEND_API_KEY = 're_test';

    expect(mailOptions().transport).toBeInstanceOf(ResendTransport);
  });

  it('fails when Resend is selected without an API key', () => {
    process.env.MAIL_TRANSPORT = 'resend';

    expect(() => mailOptions()).toThrow(
      'RESEND_API_KEY is required when MAIL_TRANSPORT is "resend"',
    );
  });

  it('logs mail instead of sending it', () => {
    process.env.MAIL_TRANSPORT = 'log';

    expect(mailOptions().transport).toBeInstanceOf(LogMailTransport);
  });

  it('rejects an unknown transport', () => {
    process.env.MAIL_TRANSPORT = 'carrier-pigeon';

    expect(() => mailOptions()).toThrow();
  });

  it('turns retries off', () => {
    process.env.MAIL_RETRY_ENABLED = 'false';

    expect(mailOptions().retry).toBe(false);
  });

  it('reads the retry policy from the environment', () => {
    process.env.MAIL_RETRY_ATTEMPTS = '5';
    process.env.MAIL_RETRY_DELAY_MS = '500';
    process.env.MAIL_RETRY_MAX_DELAY_MS = '10000';

    expect(mailOptions().retry).toEqual({
      attempts: 5,
      backoff: { delay: 500, maxDelay: 10_000 },
    });
  });

  it('rejects a negative retry delay', () => {
    process.env.MAIL_RETRY_DELAY_MS = '-1';

    expect(() => mailOptions()).toThrow();
  });
});
