/**
 * @file Faker-backed fixtures for breached/common passwords (no real breach data).
 */

import { createSeededFaker } from './seeded-faker.js';

export function createBreachedPasswordFixtures(seed: number = 1): string[] {
  const faker = createSeededFaker(seed);
  const samples: string[] = [];
  for (let i = 0; i < 10; i++) {
    samples.push(`breached-sample-${faker.string.alphanumeric(8)}`);
  }
  return samples;
}

export const BREACHED_PASSWORD_SAMPLES = createBreachedPasswordFixtures(1);
