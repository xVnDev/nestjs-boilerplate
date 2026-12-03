#!/usr/bin/env node
/**
 * Operational CLI for versioned signing and encryption secrets.
 *
 * The command never prints or logs a secret value. It delegates to the
 * application's SecretRotationService, which records an audit event with only
 * the purpose and version number.
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const USAGE = `Usage: node scripts/rotate-secret.mjs <rotate|retire> [options]

Commands:
  rotate                 Publish a new secret version and make it active
  retire                 Remove one secret version

Options:
  --purpose <name>       Secret purpose: signing (default) or encryption
  --value <secret>       Secret value; prefer --value-file to keep it out of shell history
  --value-file <path>    Read the secret value from a file
  --version <number>     Version to retire (retire only)
  -h, --help             Show this help

Environment:
  SECRET_ROTATION_GRACE_MS  Grace window before a previous signing version stops verifying
  DATABASE_URL              Required when the persistent secret store is configured

The command builds its service from the compiled application, so run
\`npm run build\` after changing TypeScript sources.`;

const COMMANDS = new Set(['rotate', 'retire']);

function requireValue(argv, index, option) {
  if (index >= argv.length || argv[index] === undefined) {
    throw new Error(`Missing value for ${option}`);
  }
  return argv[index];
}

function positiveInteger(raw, option) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${option} must be a positive integer`);
  }
  return value;
}

/**
 * Parses CLI arguments without touching the secret value in error messages.
 *
 * @param {string[]} argv
 * @returns {{ help: boolean, command?: string, purpose: string, value?: string, valueFile?: string, version?: number }}
 */
export function parseArgs(argv) {
  const parsed = {
    help: false,
    purpose: 'signing',
    value: undefined,
    valueFile: undefined,
    version: undefined,
  };
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    switch (arg) {
      case '-h':
      case '--help':
        parsed.help = true;
        break;
      case '--purpose':
        parsed.purpose = requireValue(argv, index + 1, '--purpose');
        index += 1;
        break;
      case '--value':
        parsed.value = requireValue(argv, index + 1, '--value');
        index += 1;
        break;
      case '--value-file':
        parsed.valueFile = requireValue(argv, index + 1, '--value-file');
        index += 1;
        break;
      case '--version':
        parsed.version = positiveInteger(
          requireValue(argv, index + 1, '--version'),
          '--version',
        );
        index += 1;
        break;
      default:
        if (arg.startsWith('-')) {
          throw new Error(`Unknown option ${arg}`);
        }
        positional.push(arg);
    }
  }

  if (parsed.help) return parsed;

  if (positional.length !== 1) {
    throw new Error('Expected exactly one command: rotate or retire');
  }
  const command = positional[0];
  if (!COMMANDS.has(command)) {
    throw new Error(`Unknown command ${command}`);
  }
  parsed.command = command;

  if (parsed.purpose.trim().length === 0) {
    throw new Error('--purpose must be a non-empty name');
  }

  if (command === 'rotate') {
    if (parsed.version !== undefined) {
      throw new Error('rotate does not accept --version');
    }
    if (parsed.value !== undefined && parsed.valueFile !== undefined) {
      throw new Error('Provide either --value or --value-file, not both');
    }
    if (parsed.value === undefined && parsed.valueFile === undefined) {
      throw new Error('rotate requires --value or --value-file');
    }
  }

  if (command === 'retire') {
    if (parsed.value !== undefined || parsed.valueFile !== undefined) {
      throw new Error('retire does not accept a secret value');
    }
    if (parsed.version === undefined) {
      throw new Error('retire requires --version');
    }
  }

  return parsed;
}

/* v8 ignore start -- compiled application bootstrap, exercised via the CLI */
async function loadRotationService() {
  const root = process.cwd();
  const [{ NestFactory }, { AppModule }, { SecretRotationService }] =
    await Promise.all([
      import('@nestjs/core'),
      import(pathToFileURL(resolve(root, 'dist/app.module.js')).href),
      import(
        pathToFileURL(
          resolve(
            root,
            'dist/modules/security/application/secret-rotation.service.js',
          ),
        ).href
      ),
    ]);

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  return {
    service: app.get(SecretRotationService),
    dispose: () => app.close(),
  };
}
/* v8 ignore stop */

/**
 * Runs the CLI. The service and stream dependencies are injectable so the
 * command can be tested without booting the Nest application.
 *
 * @param {string[]} argv
 * @param {{
 *   service?: { rotate: Function, retire: Function },
 *   loadService?: () => Promise<{ service: { rotate: Function, retire: Function }, dispose: () => Promise<void> }>,
 *   readFile?: Function,
 *   stdout?: { write: Function },
 *   stderr?: { write: Function },
 * }} [deps]
 * @returns {Promise<number>} process exit code
 */
export async function runCli(argv, deps = {}) {
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;
  const read = deps.readFile ?? readFile;

  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'invalid arguments';
    stderr.write(`rotate-secret: ${message}\n`);
    return 1;
  }

  if (parsed.help) {
    stdout.write(`${USAGE}\n`);
    return 0;
  }

  let service = deps.service;
  let dispose;
  try {
    if (!service) {
      const loaded = await (deps.loadService ?? loadRotationService)();
      service = loaded.service;
      dispose = loaded.dispose;
    }

    if (parsed.command === 'rotate') {
      const value =
        parsed.value !== undefined
          ? parsed.value
          : await read(parsed.valueFile, 'utf8');
      const rotated = await service.rotate(parsed.purpose, value);
      stdout.write(`rotated ${parsed.purpose} version ${rotated.version}\n`);
      return 0;
    }

    await service.retire(parsed.version, parsed.purpose);
    stdout.write(`retired ${parsed.purpose} version ${parsed.version}\n`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unexpected error';
    stderr.write(`rotate-secret: ${message}\n`);
    return 1;
  } finally {
    if (dispose) await dispose();
  }
}

const invokedPath = process.argv[1]
  ? pathToFileURL(resolve(process.argv[1])).href
  : '';
/* v8 ignore start -- process entrypoint guard */
if (import.meta.url === invokedPath) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      const message =
        error instanceof Error ? error.message : 'unexpected error';
      process.stderr.write(`rotate-secret: ${message}\n`);
      process.exitCode = 1;
    });
}
/* v8 ignore stop */
