import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import type { Response } from 'express';
import type { RequestWithId } from '../middleware/request-id.middleware.js';
import {
  AUTHZ_TIMING_HEADER,
  TimingInterceptor,
} from './timing.interceptor.js';

interface Harness {
  context: ExecutionContext;
  setHeader: ReturnType<typeof vi.fn>;
  next: CallHandler;
  response: { headersSent: boolean };
}

const createHarness = (
  request: Partial<RequestWithId>,
  headersSent = false,
): Harness => {
  const setHeader = vi.fn();
  const response = { headersSent, setHeader } as unknown as Response;
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
  const next = { handle: () => of('result') } as unknown as CallHandler;

  return {
    context,
    setHeader,
    next,
    response: response as unknown as { headersSent: boolean },
  };
};

describe('TimingInterceptor', () => {
  let interceptor: TimingInterceptor;
  let debug: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    interceptor = new TimingInterceptor();
    debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {});
  });

  afterEach(() => {
    debug.mockRestore();
  });

  it('is a pass-through without the timing header', async () => {
    const { context, setHeader, next } = createHarness({ headers: {} });

    await expect(
      lastValueFrom(interceptor.intercept(context, next)),
    ).resolves.toBe('result');

    expect(setHeader).not.toHaveBeenCalled();
    expect(debug).not.toHaveBeenCalled();
  });

  it('reports the time spent before the handler and inside it', async () => {
    const startedAt = performance.now() - 12;
    const { context, setHeader, next } = createHarness({
      headers: { [AUTHZ_TIMING_HEADER]: '1' },
      method: 'GET',
      originalUrl: '/me',
      requestId: 'request-1',
      requestStartedAt: startedAt,
    });

    await lastValueFrom(interceptor.intercept(context, next));

    const timing = setHeader.mock.calls[0] as [string, string];
    expect(timing[0]).toBe('Server-Timing');
    expect(timing[1]).toMatch(
      /^auth;dur=\d+(\.\d+)?, handler;dur=\d+(\.\d+)?$/,
    );

    const authMs = Number(/auth;dur=([\d.]+)/.exec(timing[1])?.[1]);
    expect(authMs).toBeGreaterThanOrEqual(10);
    expect(debug).toHaveBeenCalledWith(
      expect.stringMatching(
        /^GET \/me auth=[\d.]+ms handler=[\d.]+ms total=[\d.]+ms requestId=request-1$/,
      ),
    );
  });

  it('measures only the handler when the request has no start time', async () => {
    const { context, setHeader, next } = createHarness({
      headers: { [AUTHZ_TIMING_HEADER]: '1' },
      method: 'GET',
      originalUrl: '/me',
      requestId: 'request-2',
    });

    await lastValueFrom(interceptor.intercept(context, next));

    const timing = setHeader.mock.calls[0] as [string, string];
    expect(timing[1]).toMatch(/^auth;dur=0, handler;dur=/);
  });

  it('does not write a header once the response has started', async () => {
    const { context, setHeader, next } = createHarness(
      {
        headers: { [AUTHZ_TIMING_HEADER]: '1' },
        method: 'GET',
        originalUrl: '/me',
      },
      true,
    );

    await lastValueFrom(interceptor.intercept(context, next));

    expect(setHeader).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledTimes(1);
  });

  it('leaves non-HTTP contexts alone', async () => {
    const context = {
      getType: () => 'rpc',
    } as unknown as ExecutionContext;
    const next = { handle: () => of('result') } as unknown as CallHandler;

    await expect(
      lastValueFrom(interceptor.intercept(context, next)),
    ).resolves.toBe('result');
    expect(debug).not.toHaveBeenCalled();
  });
});
