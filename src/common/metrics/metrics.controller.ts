/**
 * @file Prometheus metrics scrape endpoint.
 */

import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  NotFoundException,
  Req,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Registry } from 'prom-client';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PROMETHEUS_REGISTRY } from './metrics-registry.provider.js';
import {
  METRICS_CONFIG,
  type MetricsConfig,
} from '../config/metrics.config.js';

function readHeader(req: Request, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' ? value : undefined;
}

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

@Controller()
@SkipThrottle()
export class MetricsController {
  constructor(
    @Inject(PROMETHEUS_REGISTRY) private readonly registry: Registry,
    @Inject(METRICS_CONFIG) private readonly config: MetricsConfig,
  ) {}

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async getMetrics(@Req() req: Request): Promise<string> {
    if (!this.config.enabled) {
      throw new NotFoundException();
    }

    const expected = this.config.authToken;
    if (expected) {
      const provided = readHeader(req, this.config.authHeader);
      if (!provided || !tokensMatch(provided, expected)) {
        throw new ForbiddenException();
      }
    }

    return this.registry.metrics();
  }
}
