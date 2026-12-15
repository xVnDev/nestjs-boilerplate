import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';

// The real root module globs every migration file into the coverage report
// when `DATABASE_ENABLED` is true. Those zero-hit imports merge badly with the
// migration unit specs under V8, so boot the same wiring with no migrations.
vi.mock('./config/typeorm.config.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('./config/typeorm.config.js')>();
  const asProvider = actual.typeormConfig.asProvider();
  const withoutMigrations = async () => ({
    ...(await actual.typeormConfig()),
    migrations: [],
  });

  return {
    ...actual,
    typeormConfig: Object.assign(withoutMigrations, actual.typeormConfig, {
      asProvider: () => ({ ...asProvider, useFactory: withoutMigrations }),
    }),
  };
});

import { AppController } from './app.controller.js';
import { AppModule } from './app.module.js';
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
});
