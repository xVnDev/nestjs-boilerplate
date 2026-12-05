/**
 * @file Container smoke script (P10-01d).
 * Builds the runtime image, runs it with placeholder env, waits for health,
 * curls /health, then asserts no secret marker appears in image layers.
 */

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

function run(cmd, args, options = {}) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe', ...options });
}

export function parseArgs(argv) {
  const out = {
    image: 'nestjs-ddd:local',
    envFile: '.env.production.example',
    secretMarker: 'replace_me_',
    port: '3000',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--image') out.image = argv[++i];
    else if (arg === '--env-file') out.envFile = argv[++i];
    else if (arg === '--secret-marker') out.secretMarker = argv[++i];
    else if (arg === '--port') out.port = argv[++i];
  }
  return out;
}

export function assertNoSecretMarkerInImage(image, secretMarker) {
  const history = run('docker', ['history', '--no-trunc', image]);
  const inspect = run('docker', ['inspect', image]);
  const haystack = `${history}\n${inspect}`;
  if (haystack.includes(secretMarker)) {
    throw new Error(`Secret marker "${secretMarker}" found in image layers/metadata`);
  }
}

export function smoke(options) {
  const { image, envFile, secretMarker, port } = options;
  const containerName = `nestjs-ddd-smoke-${Date.now()}`;
  const envPath = resolve(envFile);

  run('docker', ['build', '--target', 'runtime', '-t', image, '.']);
  assertNoSecretMarkerInImage(image, secretMarker);

  try {
    run('docker', [
      'run',
      '-d',
      '--rm',
      '--name',
      containerName,
      '--env-file',
      envPath,
      '-p',
      `${port}:3000`,
      image,
    ]);

    // Wait for health.
    let healthy = false;
    for (let i = 0; i < 30; i += 1) {
      try {
        const status = run('docker', [
          'inspect',
          '-f',
          '{{.State.Health.Status}}',
          containerName,
        ]).trim();
        if (status === 'healthy') {
          healthy = true;
          break;
        }
      } catch {
        // container may not be ready yet
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
    if (!healthy) throw new Error('Container did not become healthy');

    const body = run('curl', ['-fsS', `http://127.0.0.1:${port}/health`]).trim();
    if (!body.includes('ok')) {
      throw new Error(`Unexpected health response: ${body}`);
    }
    console.log(`smoke ok: ${body}`);
  } finally {
    try {
      run('docker', ['rm', '-f', containerName]);
    } catch {
      // ignore cleanup failure
    }
  }
}

export function isMainModule(argv1) {
  return argv1?.endsWith('container-smoke.mjs') ?? false;
}

/* v8 ignore start -- process entrypoint guard */
if (isMainModule(process.argv[1])) {
  smoke(parseArgs(process.argv.slice(2)));
}
/* v8 ignore stop */
