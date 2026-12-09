import { registerAs } from '@nestjs/config';
import type { HttpClientModuleOptions } from '@nestjs/http-client';
import { z } from 'zod';

/**
 * Defaults every `HttpClientModule.register()` client inherits.
 *
 * Requests time out after ten seconds per attempt and retry failed idempotent
 * calls with jittered exponential backoff. Clients can override any of it, and
 * a single request can override the client.
 *
 * @see https://docs.nestjs.com/application/http-client
 */
export const httpClientOptions = (): HttpClientModuleOptions => {
  const retryEnabled = z
    .stringbool()
    .default(true)
    .parse(process.env.HTTP_CLIENT_RETRY_ENABLED);

  return {
    headers: {
      'user-agent': process.env.HTTP_CLIENT_USER_AGENT || 'nestjs-boilerplate',
    },
    // Per-attempt limit in milliseconds; `0` disables it.
    timeout: z.coerce
      .number()
      .int()
      .min(0)
      .default(10_000)
      .parse(process.env.HTTP_CLIENT_TIMEOUT_MS),
    retry: retryEnabled
      ? {
          attempts: z.coerce
            .number()
            .int()
            .positive()
            .default(3)
            .parse(process.env.HTTP_CLIENT_RETRY_ATTEMPTS),
          backoff: {
            delay: z.coerce
              .number()
              .int()
              .min(0)
              .default(200)
              .parse(process.env.HTTP_CLIENT_RETRY_DELAY_MS),
            maxDelay: z.coerce
              .number()
              .int()
              .min(0)
              .default(30_000)
              .parse(process.env.HTTP_CLIENT_RETRY_MAX_DELAY_MS),
          },
        }
      : false,
  };
};

export const httpClientConfig = registerAs('httpClient', httpClientOptions);
