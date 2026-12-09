import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { createObserveModule } from '@nestjs/observe';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import {
  appConfig,
  envValidationSchema,
  eventEmitterConfig,
  eventEmitterOptions,
  isQueueEnabled,
  observeConfig,
  queueConfig,
} from './config/index.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Typed, validated configuration (app, events, queues, observe) available
    // app-wide.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      load: [appConfig, eventEmitterConfig, queueConfig, observeConfig],
      validationSchema: envValidationSchema,
    }),
    // In-process event bus: inject `EventEmitter2` and listen with `@OnEvent()`.
    EventEmitterModule.forRoot(eventEmitterOptions()),
    // BullMQ job queues: registered only with a reachable Redis, so the app
    // boots without one until `QUEUE_ENABLED=true`.
    ConditionalModule.registerWhen(
      BullModule.forRootAsync(queueConfig.asProvider()),
      isQueueEnabled,
    ),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ConditionalModule.registerWhen(
      ObserveModule.forRootAsync(observeConfig.asProvider()),
      (env) => !!env.OBSERVE_APP_KEY && !!env.OBSERVE_APP_SECRET,
    ),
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
