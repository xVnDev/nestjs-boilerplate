import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { AppService } from './app.service.js';

// The decorator metadata emitted by the test transform contains a
// `typeof AppService === 'undefined'` guard that V8 reports as an uncoverable
// branch. Ignore only that generated code, not the controller methods.
/* v8 ignore start */
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}
  /* v8 ignore stop */

  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
