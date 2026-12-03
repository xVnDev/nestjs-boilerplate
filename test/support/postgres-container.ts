/**
 * @file Testcontainers Postgres helper for E2E specs.
 */

import { Client } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';

export interface PostgresContainerHandle {
  container: Awaited<ReturnType<GenericContainer['start']>>;
  url: string;
}

const READY_TIMEOUT_MS = 30_000;
const READY_RETRY_MS = 250;
const CONNECT_TIMEOUT_MS = 2_000;

/**
 * Waits until Postgres accepts a real TCP connection and answers a query.
 *
 * The container log message can appear while the entrypoint's temporary
 * server is still initialising, so a log-only wait strategy occasionally hands
 * out a URL that resets the first connection (`ECONNRESET`). Retrying a query
 * makes every E2E spec start against a server that is actually ready.
 *
 * @param url - Connection URL exposed by the running container.
 * @returns A promise that resolves once `SELECT 1` succeeds.
 */
async function waitForPostgres(url: string): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let lastError: unknown;

  while (Date.now() < deadline) {
    const client = new Client({
      connectionString: url,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    });

    try {
      await client.connect();
      await client.query('SELECT 1');
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, READY_RETRY_MS));
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Postgres did not become ready in time');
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
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections'),
    )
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
