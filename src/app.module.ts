import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { LoggingModule } from './common/logging/index.js';
import {
  appConfig,
  envValidationSchema,
  loggingConfig,
  observeConfig,
} from './config/index.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Typed, validated configuration (app, logging, observe) available app-wide.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      load: [appConfig, loggingConfig, observeConfig],
      validationSchema: envValidationSchema,
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ConditionalModule.registerWhen(
      ObserveModule.forRootAsync(observeConfig.asProvider()),
      (env) => !!env.OBSERVE_APP_KEY && !!env.OBSERVE_APP_SECRET,
    ),
    // Structured logs fanned out to stdout, a file, and/or Elasticsearch or
    // OpenSearch, available to every module through the global module.
    LoggingModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Validate request data typed with a `createZodDto` class.
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // Serialize responses annotated with `@ZodSerializerDto`.
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
  ],
})
export class AppModule {}
