#!/usr/bin/env node
/**
 * @file Container healthcheck script used by the production Docker image.
 * Exits 0 when GET /health responds 200, otherwise exits 1.
 */

const port = process.env.PORT ?? '3000';
const url = `http://127.0.0.1:${port}/health`;

try {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (response.status !== 200) {
    console.error(`healthcheck failed: status ${response.status}`);
    process.exit(1);
  }
  process.exit(0);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`healthcheck failed: ${message}`);
  process.exit(1);
}