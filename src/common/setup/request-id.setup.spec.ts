import type { INestApplication } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Request, RequestHandler, Response } from 'express';
import {
  REQUEST_ID_HEADER,
  type RequestWithId,
} from '../middleware/request-id.middleware.js';
import { setupRequestId } from './request-id.setup.js';

const createApp = (tracer?: { currentTraceId: () => string | null }) => {
  const use = vi.fn<(handler: RequestHandler) => void>();
  const app = {
    get: vi.fn((token: unknown) => {
      if (token !== ModuleRef) {
        throw new Error('unexpected token');
      }

      return {
        get: vi.fn(() => {
          if (!tracer) {
            throw new Error('TracerService not registered');
          }

          return tracer;
        }),
      };
    }),
    use,
  };

  return { app: app as unknown as INestApplication, use };
};

const runMiddleware = (handler: RequestHandler, header?: string) => {
  const req = {
    headers: header === undefined ? {} : { [REQUEST_ID_HEADER]: header },
  } as Request;
  const setHeader = vi.fn();
  const response = {
    setHeader,
    getHeader: vi.fn(),
  } as unknown as Response;
  const next = vi.fn();

  handler(req, response, next);

  return { req: req as RequestWithId, setHeader, next };
};

describe('setupRequestId', () => {
  it('uses the tracer id when Observe is registered', () => {
    const { app, use } = createApp({ currentTraceId: () => 'trace-123' });

    setupRequestId(app);

    expect(use).toHaveBeenCalledOnce();
    const { req, setHeader, next } = runMiddleware(
      use.mock.calls[0][0],
      'client-id',
    );

    expect(req.requestId).toBe('trace-123');
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'trace-123');
    expect(next).toHaveBeenCalledOnce();
  });

  it('falls back to the request id when Observe is not registered', () => {
    const { app, use } = createApp();

    setupRequestId(app);

    const { req } = runMiddleware(use.mock.calls[0][0], 'client-id');

    expect(req.requestId).toBe('client-id');
  });
});
