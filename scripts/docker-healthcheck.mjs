#!/usr/bin/env node
/**
 * @file Container healthcheck script used by the production Docker image.
 * Exits 0 when GET /health responds 200, otherwise exits 1.
 */

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Probes the local health endpoint.
 *
 * Dependencies are injectable so the probe can be exercised without a live
 * server or a real process exit.
 *
 * @param {{
 *   port?: string,
 *   fetchImpl?: typeof fetch,
 *   logError?: (message: string) => void,
 * }} [deps]
 * @returns {Promise<number>} process exit code
 */
export async function healthcheck(deps = {}) {
  const port = deps.port ?? process.env.PORT ?? '3000';
  const fetchImpl = deps.fetchImpl ?? fetch;
  const logError = deps.logError ?? console.error;
  const url = `http://127.0.0.1:${port}/health`;

  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(5000) });
    if (response.status !== 200) {
      logError(`healthcheck failed: status ${response.status}`);
      return 1;
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logError(`healthcheck failed: ${message}`);
    return 1;
  }
}

/* v8 ignore start -- process entrypoint guard */
const invokedPath = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : '';
if (import.meta.url === invokedPath) {
  process.exit(await healthcheck());
}
/* v8 ignore stop */
