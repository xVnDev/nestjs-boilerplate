/**
 * @file Metrics module providing a shared Prometheus registry.
 */

import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { metricsConfig } from '../config/metrics.config.js';
import {
  PROMETHEUS_REGISTRY,
  createMetricsRegistry,
} from './metrics-registry.provider.js';
import { MetricsController } from './metrics.controller.js';

@Global()
@Module({
  imports: [ConfigModule.forFeature(metricsConfig)],
  controllers: [MetricsController],
  providers: [
    {
      provide: PROMETHEUS_REGISTRY,
      useFactory: (): ReturnType<typeof createMetricsRegistry> =>
        createMetricsRegistry(),
    },
  ],
  exports: [PROMETHEUS_REGISTRY, ConfigModule],
})
export class MetricsModule {}
