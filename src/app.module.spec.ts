import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppModule } from './app.module.js';
import { AppLogger } from './common/logging/index.js';
import { nodeEnvs } from './config/index.js';

// The module is otherwise only bootstrapped by `main.ts` and the e2e suite, so
// this unit test keeps its wiring in the coverage report SonarQube consumes.
describe('AppModule', () => {
  let app: TestingModule;

  beforeEach(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
  });

  afterEach(async () => {
    await app.close();
  });

  it('provides the application controller', () => {
    expect(app.get(AppController).getHello()).toBe('Hello World!');
  });

  it('exposes the validated app configuration globally', () => {
    expect(nodeEnvs).toContain(app.get(ConfigService).get('app.env'));
  });

  it('exposes the validated logging configuration globally', () => {
    expect(app.get(ConfigService).get('logging.level')).toBe('info');
  });

  it('provides the application logger', () => {
    expect(app.get(AppLogger)).toBeInstanceOf(AppLogger);
  });
});
