/**
 * @file Testcontainers Postgres helper for E2E specs.
 */

import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';

const READY_TIMEOUT_MS = 30_000;
const READY_RETRY_MS = 250;

export interface PostgresContainerHandle {
  container: Awaited<ReturnType<GenericContainer['start']>>;
  url: string;
}

/**
 * Polls the container over TCP until Postgres answers a real query. The log
 * message used previously can match the temporary initdb server, which only
 * listens on a Unix socket, so connecting as soon as it appeared raced with
 * the final server start and surfaced as ECONNRESET in CI.
 *
 * @param url Postgres connection URL of the started container.
 */
async function waitForPostgres(url: string): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let lastError: unknown;

  while (Date.now() < deadline) {
    const client = new Client({
      connectionString: url,
      connectionTimeoutMillis: 2_000,
    });

    try {
      await client.connect();
      await client.query('SELECT 1');
      await client.end();
      return;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => undefined);
      await delay(READY_RETRY_MS);
    }
  }

  throw new Error(
    `Postgres did not accept connections within ${READY_TIMEOUT_MS}ms: ${String(lastError)}`,
  );
}

/**
 * Starts a Postgres container and returns its connection URL.
 *
 * @returns A handle with the container and connection URL.
 */
export async function startPostgres(): Promise<PostgresContainerHandle> {
  const container = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({
      POSTGRES_USER: 'postgres',
      POSTGRES_PASSWORD: 'postgres',
      POSTGRES_DB: 'nestjs_ddd',
    })
    .withExposedPorts(5432)
    .withWaitStrategy(Wait.forListeningPorts())
    .start();

  const host = container.getHost();
  const port = container.getMappedPort(5432);
  const url = `postgres://postgres:postgres@${host}:${port}/nestjs_ddd`;

  try {
    await waitForPostgres(url);
  } catch (error) {
    await container.stop().catch(() => undefined);
    throw error;
  }

  return { container, url };
}
