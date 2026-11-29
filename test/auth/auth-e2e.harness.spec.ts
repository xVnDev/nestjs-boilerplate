import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createAuthE2EHarness } from './auth-e2e.harness.js';
import { createSeededFaker } from '../../src/common/fixtures/seeded-faker.js';

describe('Auth E2E harness', () => {
  it('boots with zero external services', async () => {
    const harness = await createAuthE2EHarness({ seed: 1 });
    expect(harness.app).toBeTruthy();
    await harness.close();
  });

  it('seeds deterministic faker fixtures', async () => {
    const a = createSeededFaker(7).string.uuid();
    const b = createSeededFaker(7).string.uuid();
    expect(a).toBe(b);
  });

  it('records queue jobs and advances clock', async () => {
    const harness = await createAuthE2EHarness({ seed: 2 });
    const { email, password } = await harness.seedUser({
      emailVerified: false,
    });
    // trigger verification mail by login (unverified)
    await request(harness.app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect(harness.queue.enqueue).toHaveBeenCalled();
    const before = harness.clock.now().getTime();
    harness.advanceClock(1000);
    expect(harness.clock.now().getTime()).toBe(before + 1000);
    await harness.close();
  });
});
