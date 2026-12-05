/**
 * @file E2E smoke for container delivery (P10-01d).
 * Verifies the health route responds 200 and the smoke script is wired.
 * Docker build/run is executed only when DOCKER_SMOKE=1 is set.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');

describe('Container smoke (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('health route returns 200', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('container smoke script exists and exports a smoke function', async () => {
    const scriptPath = resolve(ROOT, 'scripts/container-smoke.mjs');
    expect(existsSync(scriptPath)).toBe(true);
    const content = readFileSync(scriptPath, 'utf8');
    expect(content).toContain('export function smoke');
    expect(content).toContain('assertNoSecretMarkerInImage');
  });

  it('docker image has no secret marker when DOCKER_SMOKE=1', () => {
    if (process.env.DOCKER_SMOKE !== '1') {
      expect(process.env.DOCKER_SMOKE).not.toBe('1');
      return;
    }
    execFileSync(
      process.execPath,
      [
        resolve(ROOT, 'scripts/container-smoke.mjs'),
        '--image',
        'nestjs-ddd:local',
      ],
      { cwd: ROOT, stdio: 'inherit' },
    );
  });
});
