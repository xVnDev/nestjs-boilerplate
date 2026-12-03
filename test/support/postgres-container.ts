/**
 * @file Testcontainers Postgres helper for E2E specs.
 *
 * CI has a Docker daemon, so specs get an isolated container. Locally Docker is
 * optional (README), so when no container runtime is available the helper
 * provisions a throwaway database on the configured `DATABASE_URL` server
 * instead. Both paths hand back the same `{ container, url }` shape.
 */

import { existsSync } from 'node:fs';
import { Client } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';

export interface PostgresContainerHandle {
  container: { stop(): Promise<unknown> };
  url: string;
}

const READY_TIMEOUT_MS = 30_000;
const READY_RETRY_MS = 250;
const CONNECT_TIMEOUT_MS = 2_000;

/**
 * Checks common Docker endpoints without importing the container runtime.
 *
 * @returns True when a local Docker socket/pipe is present.
 */
function hasContainerRuntime(): boolean {
  const dockerHost = process.env.DOCKER_HOST ?? '';

  if (dockerHost.startsWith('unix://')) {
    return existsSync(dockerHost.slice('unix://'.length));
  }

  if (dockerHost.startsWith('npipe://')) {
    const pipe = dockerHost
      .slice('npipe://'.length)
      .replace(/^\/+/, '//./');
    return existsSync(pipe);
  }

  if (process.platform === 'win32') {
    return [
      '\\\\.\\pipe\\docker_engine',
      '\\\\.\\pipe\\dockerDesktopLinuxEngine',
    ].some((pipe) => existsSync(pipe));
  }

  return existsSync('/var/run/docker.sock') || existsSync('/run/docker.sock');
}

/**
 * Indicates whether {@link startPostgres} can provide a database.
 *
 * @returns True when Docker is reachable or a `DATABASE_URL` fallback exists.
 */
export function canStartPostgres(): boolean {
  return hasContainerRuntime() || Boolean(process.env.DATABASE_URL?.trim());
}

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

let isolatedDatabaseSequence = 0;

/**
 * Creates a fresh database on the server behind `baseUrl`.
 *
 * @param baseUrl - Postgres URL that identifies the server and credentials.
 * @returns A handle whose `stop()` drops the database again.
 */
async function startIsolatedDatabase(
  baseUrl: string,
): Promise<PostgresContainerHandle> {
  isolatedDatabaseSequence += 1;
  const suffix = `${Date.now().toString(36)}_${isolatedDatabaseSequence}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const database = `e2e_${suffix}`.toLowerCase();
  const isolatedUrl = new URL(baseUrl);
  isolatedUrl.pathname = `/${database}`;

  const admin = new Client({
    connectionString: baseUrl,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
  } finally {
    await admin.end().catch(() => undefined);
  }

  try {
    await waitForPostgres(isolatedUrl.toString());
  } catch (error) {
    await dropIsolatedDatabase(baseUrl, database).catch(() => undefined);
    throw error;
  }

  return {
    container: {
      stop: async () => {
        await dropIsolatedDatabase(baseUrl, database);
      },
    },
    url: isolatedUrl.toString(),
  };
}

/**
 * Terminates connections and drops a database created for one spec file.
 *
 * @param baseUrl - Postgres URL that identifies the server and credentials.
 * @param database - Database name to drop.
 */
async function dropIsolatedDatabase(
  baseUrl: string,
  database: string,
): Promise<void> {
  const admin = new Client({
    connectionString: baseUrl,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  await admin.connect();
  try {
    await admin.query(
      'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
      [database],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${database}"`);
  } finally {
    await admin.end().catch(() => undefined);
  }
}

/**
 * Recognises the error testcontainers raises when no daemon is reachable.
 *
 * @param error - Error thrown while starting a container.
 * @returns True when the caller should fall back to `DATABASE_URL`.
 */
function isMissingContainerRuntime(error: unknown): boolean {
  return (
    error instanceof Error &&
    /container runtime|docker|ECONNREFUSED|ENOENT/i.test(error.message)
  );
}

/**
 * Starts a Postgres container and returns its connection URL.
 *
 * Falls back to a throwaway database on `DATABASE_URL` when Docker is not
 * available, so local runs stay possible without a container runtime.
 *
 * @returns A handle with the container and connection URL.
 */
export async function startPostgres(): Promise<PostgresContainerHandle> {
  const baseUrl = process.env.DATABASE_URL?.trim();

  if (!hasContainerRuntime()) {
    if (!baseUrl) {
      throw new Error(
        'No Docker runtime and DATABASE_URL is not set; cannot provision Postgres for E2E.',
      );
    }
    return startIsolatedDatabase(baseUrl);
  }

  let container: Awaited<ReturnType<GenericContainer['start']>>;
  try {
    container = await new GenericContainer('postgres:16-alpine')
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
  } catch (error) {
    if (baseUrl && isMissingContainerRuntime(error)) {
      return startIsolatedDatabase(baseUrl);
    }
    throw error;
  }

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
