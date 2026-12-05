/**
 * @file Deterministic benchmark scenarios (P10-03a).
 * Uses seeded faker fixtures; no real credentials or PII.
 */

import { faker } from '@faker-js/faker';

export type BenchmarkScenario = {
  name: string;
  method: 'GET' | 'POST';
  path: string;
  headers?: Record<string, string>;
  body?: string;
};

export const DEFAULT_BENCHMARK_SEED = 20261205;

export function buildBenchmarkScenarios(
  seed = DEFAULT_BENCHMARK_SEED,
): BenchmarkScenario[] {
  faker.seed(seed);

  const loginPayload = {
    email: `bench.user+${seed}@example.invalid`,
    // placeholder password for load-shape only; not a real credential
    password: `Bench-${faker.string.alphanumeric(12)}!`,
  };

  return [
    {
      name: 'health',
      method: 'GET',
      path: '/health',
    },
    {
      name: 'login',
      method: 'POST',
      path: '/auth/login',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(loginPayload),
    },
    {
      name: 'users-read',
      method: 'GET',
      path: '/admin/users?page=1&limit=10',
    },
  ];
}
