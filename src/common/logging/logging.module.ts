import { Global, Module } from '@nestjs/common';
import { AppLogger } from './app-logger.js';

/**
 * Makes the application logger injectable everywhere and lets bootstrap attach
 * it to Nest's system logging with `app.useLogger(app.get(AppLogger))`.
 */
@Global()
@Module({
  providers: [AppLogger],
  exports: [AppLogger],
})
export class LoggingModule {}
