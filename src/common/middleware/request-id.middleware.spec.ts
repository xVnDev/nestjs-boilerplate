import type { Request, Response } from 'express';
import {
  LOCALE_VARY_HEADERS,
  REQUEST_ID_HEADER,
  mergeVary,
  requestIdMiddleware,
  resolveRequestId,
  type RequestWithId,
  type TraceIdProvider,
} from './request-id.middleware.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const createResponse = (
  initial: Record<string, string | number | string[]> = {},
) => {
  const headers = new Map<string, string | number | string[]>(
    Object.entries(initial).map(([name, value]) => [name.toLowerCase(), value]),
  );
  const response = {
    setHeader: vi.fn((name: string, value: string | number | string[]) => {
      headers.set(name.toLowerCase(), value);
    }),
    getHeader: vi.fn((name: string) => headers.get(name.toLowerCase())),
  };

  return {
    headers,
    response: response as unknown as Response,
    setHeader: response.setHeader,
  };
};

const run = (
  header: string | string[] | undefined,
  traceId?: TraceIdProvider,
  initial: Record<string, string | number | string[]> = {},
) => {
  const req = {
    headers: header === undefined ? {} : { [REQUEST_ID_HEADER]: header },
  } as Request;
  const next = vi.fn();
  const { response, setHeader, headers } = createResponse(initial);

  requestIdMiddleware(traceId)(req, response, next);

  return { req: req as RequestWithId, next, setHeader, headers };
};

describe('resolveRequestId', () => {
  it('keeps a single short token', () => {
    expect(resolveRequestId('proxy-42:abc.def_ghi')).toBe(
      'proxy-42:abc.def_ghi',
    );
  });

  it('reads the first value of a repeated header', () => {
    expect(resolveRequestId(['first', 'second'])).toBe('first');
  });

  it('mints a UUID when the header is absent', () => {
    expect(resolveRequestId(undefined)).toMatch(UUID);
  });

  it.each([
    ['an empty value', ''],
    ['a value with a space', 'not a token'],
    ['a control character', 'id\ninjected'],
    ['an oversized value', 'a'.repeat(129)],
    ['a repeated header whose first value is invalid', ['bad id', 'good']],
  ])('mints a UUID for %s', (_name, header) => {
    const id = resolveRequestId(header);

    expect(id).toMatch(UUID);
    expect(id).not.toBe(header);
  });
});

describe('mergeVary', () => {
  it('adds the locale headers when none were set', () => {
    expect(mergeVary(undefined, LOCALE_VARY_HEADERS)).toBe(
      'Accept-Language, x-lang',
    );
  });

  it('keeps what an earlier layer set, in its order', () => {
    expect(mergeVary('Origin', LOCALE_VARY_HEADERS)).toBe(
      'Origin, Accept-Language, x-lang',
    );
  });

  it('adds only the names that are missing', () => {
    expect(mergeVary('accept-language', LOCALE_VARY_HEADERS)).toBe(
      'accept-language, x-lang',
    );
  });

  it('splits a list, trims it and drops empty entries', () => {
    expect(mergeVary(' Origin , , Accept-Language ', ['x-lang'])).toBe(
      'Origin, Accept-Language, x-lang',
    );
  });

  it('joins an array header', () => {
    expect(mergeVary(['Origin', 'Cookie'], ['x-lang'])).toBe(
      'Origin, Cookie, x-lang',
    );
  });

  it('renders a numeric header value', () => {
    expect(mergeVary(86_400, ['x-lang'])).toBe('86400, x-lang');
  });
});

describe('requestIdMiddleware', () => {
  it('gives a request without a header a UUID, on the response too', () => {
    const { req, headers, next } = run(undefined);

    expect(req.requestId).toMatch(UUID);
    expect(req.requestStartedAt).toEqual(expect.any(Number));
    expect(headers.get(REQUEST_ID_HEADER)).toBe(req.requestId);
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it('echoes a valid client id', () => {
    const { req, headers } = run('gateway-abc');

    expect(req.requestId).toBe('gateway-abc');
    expect(headers.get(REQUEST_ID_HEADER)).toBe('gateway-abc');
  });

  it('prefers the id the tracer already gave the request', () => {
    const traceId = vi.fn(() => 'trace-123');

    const { req, headers } = run('client-id', traceId);

    expect(traceId).toHaveBeenCalledOnce();
    expect(req.requestId).toBe('trace-123');
    expect(headers.get(REQUEST_ID_HEADER)).toBe('trace-123');
  });

  it('falls back to the header when the tracer has no id', () => {
    const { req } = run('client-id', () => null);

    expect(req.requestId).toBe('client-id');
  });

  it('falls back to a UUID when the tracer has no id and the header is bad', () => {
    const { req } = run('bad id', () => null);

    expect(req.requestId).toMatch(UUID);
  });

  it('adds the locale headers to Vary', () => {
    const { headers } = run(undefined);

    expect(headers.get('vary')).toBe('Accept-Language, x-lang');
  });

  it('merges Vary with what an earlier layer set', () => {
    const { headers } = run(undefined, undefined, { Vary: 'Origin' });

    expect(headers.get('vary')).toBe('Origin, Accept-Language, x-lang');
  });
});
