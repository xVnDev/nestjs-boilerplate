import { randomUUID } from 'node:crypto';
import { REQUEST_ID_PATTERN } from '@nestjs/observe';
import type { Request, RequestHandler } from 'express';

/** The header that carries the id of one request, in and out. */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * The request headers locale resolution reads.
 *
 * Two clients can ask the same URL for a different language, so every cache
 * between the client and the app must key its entries by these headers.
 */
export const LOCALE_VARY_HEADERS = ['Accept-Language', 'x-lang'] as const;

/** The id this request runs under, when a tracer can name it. */
export type TraceIdProvider = () => string | null;

/** An Express request carrying the id the middleware resolved. */
export type RequestWithId = Request & {
  requestId?: string;
  /** When the request entered the app, for the timing interceptor. */
  requestStartedAt?: number;
};

/**
 * Keeps a client id that is a single short token and mints a UUID otherwise.
 *
 * The pattern is Observe's: an id the app echoes here is the trace id its logs
 * carry, so a value one side rejects would make the two disagree.
 */
export function resolveRequestId(
  header: string | string[] | undefined,
): string {
  const value = Array.isArray(header) ? header[0] : header;

  return value !== undefined && REQUEST_ID_PATTERN.test(value)
    ? value
    : randomUUID();
}

/**
 * Adds names to `Vary` without dropping what an earlier layer set.
 *
 * Names are compared case-insensitively, because HTTP header names are, and
 * appear once in the order they were first seen.
 */
export function mergeVary(
  current: string | number | string[] | undefined,
  names: readonly string[],
): string {
  const values = (
    Array.isArray(current)
      ? current
      : current === undefined
        ? []
        : [String(current)]
  )
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean);
  const seen = new Set(values.map((value) => value.toLowerCase()));

  for (const name of names) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      values.push(name);
      seen.add(key);
    }
  }

  return values.join(', ');
}

/**
 * Gives every request an `x-request-id`, on the request and the response.
 *
 * A linked tracer already named the request, so its id wins: the value in the
 * header is the trace id the log lines of that request carry. Without one, a
 * valid client header is kept, and anything else becomes a fresh UUID. The
 * response also varies by the headers the locale comes from, so a cache does
 * not serve one language to a client that asked for another.
 */
export function requestIdMiddleware(traceId?: TraceIdProvider): RequestHandler {
  return (req, res, next) => {
    const id = traceId?.() ?? resolveRequestId(req.headers[REQUEST_ID_HEADER]);

    (req as RequestWithId).requestId = id;
    // Before the guards: the timing interceptor measures the auth path from
    // here, and the handler from its own entry.
    (req as RequestWithId).requestStartedAt = performance.now();
    res.setHeader(REQUEST_ID_HEADER, id);
    res.setHeader(
      'Vary',
      mergeVary(res.getHeader('Vary'), LOCALE_VARY_HEADERS),
    );
    next();
  };
}
