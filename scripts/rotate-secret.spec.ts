/**
 * @file Unit tests for the secrets-rotation CLI.
 */

import { describe, expect, it, vi } from 'vitest';

const nest = vi.hoisted(() => {
  const appContext = {
    get: vi.fn(),
    close: vi.fn(async () => undefined),
  };
  const createApplicationContext = vi.fn(
    async (..._args: unknown[]) => appContext,
  );
  return { appContext, createApplicationContext };
});

vi.mock('@nestjs/core', () => ({
  NestFactory: { createApplicationContext: nest.createApplicationContext },
}));

const modulePath = './rotate-secret.mjs';
const cli = (await import(modulePath)) as {
  USAGE: string;
  parseArgs: (argv: string[]) => {
    help: boolean;
    command?: string;
    purpose: string;
    value?: string;
    valueFile?: string;
    version?: number;
  };
  runCli: (
    argv: string[],
    deps?: {
      service?: { rotate: any; retire: any };
      loadService?: () => Promise<{
        service: { rotate: any; retire: any };
        dispose: () => Promise<void>;
      }>;
      readFile?: any;
      stdout?: { write: any };
      stderr?: { write: any };
    },
  ) => Promise<number>;
};

function streams() {
  return {
    stdout: { write: vi.fn() },
    stderr: { write: vi.fn() },
  };
}

describe('rotate-secret parseArgs', () => {
  it('parses a rotate command with a value file and default purpose', () => {
    expect(
      cli.parseArgs(['rotate', '--value-file', 'keys/new-private.pem']),
    ).toMatchObject({
      command: 'rotate',
      purpose: 'signing',
      valueFile: 'keys/new-private.pem',
      help: false,
    });
  });

  it('parses a retire command with an explicit purpose and version', () => {
    expect(
      cli.parseArgs(['retire', '--purpose', 'encryption', '--version', '7']),
    ).toMatchObject({
      command: 'retire',
      purpose: 'encryption',
      version: 7,
    });
  });

  it('returns help without requiring a command', () => {
    expect(cli.parseArgs(['--help'])).toEqual({
      help: true,
      purpose: 'signing',
    });
  });

  it('returns help for the short flag', () => {
    expect(cli.parseArgs(['-h'])).toEqual({
      help: true,
      purpose: 'signing',
    });
  });

  it.each([
    [['rotate', '--value'], 'Missing value for --value'],
    [['rotate', '--value', 'secret', '--value-file', 'x'], 'Provide either'],
    [['rotate'], 'rotate requires --value or --value-file'],
    [['retire'], 'retire requires --version'],
    [['retire', '--version', '0'], 'positive integer'],
    [['retire', '--version', 'abc'], 'positive integer'],
    [['retire', '--version', '1', '--value', 'secret'], 'does not accept'],
    [['rotate', '--value', 'secret', '--version', '1'], 'does not accept'],
    [['rotate', '--value', 'secret', '--bogus'], 'Unknown option'],
    [['frobnicate'], 'Unknown command'],
    [[], 'Expected exactly one command'],
  ])('rejects invalid arguments %j', (argv, message) => {
    expect(() => cli.parseArgs(argv as string[])).toThrow(String(message));
  });

  it('rejects more than one command', () => {
    expect(() => cli.parseArgs(['rotate', 'retire'])).toThrow(
      'Expected exactly one command',
    );
  });

  it('rejects an empty purpose name', () => {
    expect(() =>
      cli.parseArgs(['rotate', '--value', 'secret', '--purpose', '']),
    ).toThrow('--purpose must be a non-empty name');
  });

  it('does not echo a rejected secret in the error', () => {
    try {
      cli.parseArgs(['rotate', '--value', 'super-secret', '--version', '1']);
    } catch (error) {
      expect((error as Error).message).not.toContain('super-secret');
    }
  });
});

describe('rotate-secret runCli', () => {
  it('prints help without loading a service', async () => {
    const io = streams();
    const service = { rotate: vi.fn(), retire: vi.fn() };

    const code = await cli.runCli(['--help'], { service, ...io });

    expect(code).toBe(0);
    expect(io.stdout.write).toHaveBeenCalledWith(`${cli.USAGE}\n`);
    expect(service.rotate).not.toHaveBeenCalled();
    expect(service.retire).not.toHaveBeenCalled();
  });

  it('loads the compiled service and disposes the application context', async () => {
    const io = streams();
    const service = {
      rotate: vi.fn(async () => ({ version: 6 })),
      retire: vi.fn(),
    };
    const dispose = vi.fn(async () => undefined);
    const loadService = vi.fn(async () => ({ service, dispose }));

    const code = await cli.runCli(['rotate', '--value', 'super-secret'], {
      loadService,
      ...io,
    });

    expect(code).toBe(0);
    expect(loadService).toHaveBeenCalledTimes(1);
    expect(service.rotate).toHaveBeenCalledWith('signing', 'super-secret');
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('reports service bootstrap failures as a non-zero exit code', async () => {
    const io = streams();
    const loadService = vi.fn(async () => {
      throw new Error('dist build missing');
    });

    const code = await cli.runCli(['rotate', '--value', 'super-secret'], {
      loadService,
      ...io,
    });

    expect(code).toBe(1);
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: dist build missing\n',
    );
  });

  it('rotates a secret without printing the value', async () => {
    const io = streams();
    const rotate = vi.fn(async (purpose: string, value: string) => ({
      version: 4,
      purpose,
      value,
    }));
    const service = { rotate, retire: vi.fn() };

    const code = await cli.runCli(['rotate', '--value', 'super-secret'], {
      service,
      ...io,
    });

    expect(code).toBe(0);
    expect(rotate).toHaveBeenCalledWith('signing', 'super-secret');
    expect(io.stdout.write).toHaveBeenCalledWith('rotated signing version 4\n');
    expect(
      io.stdout.write.mock.calls.flat().join('') +
        io.stderr.write.mock.calls.flat().join(''),
    ).not.toContain('super-secret');
  });

  it('reads the secret from a file', async () => {
    const io = streams();
    const readFile = vi.fn(async () => 'file-secret\n');
    const rotate = vi.fn(async (purpose: string, value: string) => ({
      version: 5,
      purpose,
      value,
    }));

    const code = await cli.runCli(
      ['rotate', '--purpose', 'encryption', '--value-file', 'secret.txt'],
      { service: { rotate, retire: vi.fn() }, readFile, ...io },
    );

    expect(code).toBe(0);
    expect(readFile).toHaveBeenCalledWith('secret.txt', 'utf8');
    expect(rotate).toHaveBeenCalledWith('encryption', 'file-secret\n');
    expect(io.stdout.write).toHaveBeenCalledWith(
      'rotated encryption version 5\n',
    );
  });

  it('retires a version by purpose', async () => {
    const io = streams();
    const retire = vi.fn(async () => undefined);

    const code = await cli.runCli(
      ['retire', '--purpose', 'encryption', '--version', '2'],
      { service: { rotate: vi.fn(), retire }, ...io },
    );

    expect(code).toBe(0);
    expect(retire).toHaveBeenCalledWith(2, 'encryption');
    expect(io.stdout.write).toHaveBeenCalledWith(
      'retired encryption version 2\n',
    );
  });

  it('reports argument errors without a stack trace or secret', async () => {
    const io = streams();
    const service = { rotate: vi.fn(), retire: vi.fn() };

    const code = await cli.runCli(
      ['rotate', '--value', 'super-secret', '--version', '1'],
      { service, ...io },
    );

    expect(code).toBe(1);
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: rotate does not accept --version\n',
    );
    expect(io.stderr.write.mock.calls.flat().join('')).not.toContain(
      'super-secret',
    );
    expect(service.rotate).not.toHaveBeenCalled();
  });

  it('reports service failures as a non-zero exit code', async () => {
    const io = streams();
    const rotate = vi.fn(async () => {
      throw new Error('store unavailable');
    });

    const code = await cli.runCli(['rotate', '--value', 'super-secret'], {
      service: { rotate, retire: vi.fn() },
      ...io,
    });

    expect(code).toBe(1);
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: store unavailable\n',
    );
    expect(io.stderr.write.mock.calls.flat().join('')).not.toContain(
      'super-secret',
    );
  });

  it('reports retire failures as a non-zero exit code', async () => {
    const io = streams();
    const retire = vi.fn(async () => {
      throw new Error('cannot retire active secret');
    });

    const code = await cli.runCli(
      ['retire', '--purpose', 'signing', '--version', '3'],
      { service: { rotate: vi.fn(), retire }, ...io },
    );

    expect(code).toBe(1);
    expect(retire).toHaveBeenCalledWith(3, 'signing');
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: cannot retire active secret\n',
    );
  });

  it('reports secret-file read failures as a non-zero exit code', async () => {
    const io = streams();
    const readFile = vi.fn(async () => {
      throw new Error('ENOENT: missing secret file');
    });
    const rotate = vi.fn();

    const code = await cli.runCli(['rotate', '--value-file', 'missing.pem'], {
      service: { rotate, retire: vi.fn() },
      readFile,
      ...io,
    });

    expect(code).toBe(1);
    expect(rotate).not.toHaveBeenCalled();
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: ENOENT: missing secret file\n',
    );
  });

  it('reports non-Error failures without leaking internals', async () => {
    const io = streams();
    const rotate = vi.fn(async () => {
      throw 'plain-failure';
    });

    const code = await cli.runCli(['rotate', '--value', 'super-secret'], {
      service: { rotate, retire: vi.fn() },
      ...io,
    });

    expect(code).toBe(1);
    expect(io.stderr.write).toHaveBeenCalledWith(
      'rotate-secret: unexpected error\n',
    );
  });

  it('writes to the process streams when no streams are injected', async () => {
    const stdoutWrite = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const stderrWrite = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);

    try {
      const retire = vi.fn(async () => undefined);
      const code = await cli.runCli(['retire', '--version', '1'], {
        service: { rotate: vi.fn(), retire },
      });
      expect(code).toBe(0);
      expect(stdoutWrite).toHaveBeenCalledWith('retired signing version 1\n');
    } finally {
      stdoutWrite.mockRestore();
      stderrWrite.mockRestore();
    }
  });

  it('writes argument errors to the process stderr by default', async () => {
    const stdoutWrite = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const stderrWrite = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);

    try {
      const code = await cli.runCli(['frobnicate']);
      expect(code).toBe(1);
      expect(stderrWrite).toHaveBeenCalledWith(
        'rotate-secret: Unknown command frobnicate\n',
      );
      expect(stdoutWrite).not.toHaveBeenCalled();
    } finally {
      stdoutWrite.mockRestore();
      stderrWrite.mockRestore();
    }
  });
});

describe('rotate-secret entrypoint guard', () => {
  it('does not run the CLI when the script path is absent', async () => {
    const argv = process.argv;
    const original = argv[1];

    vi.resetModules();
    argv.splice(1, 1);
    try {
      const fresh = (await import(modulePath)) as typeof cli;
      expect(typeof fresh.runCli).toBe('function');
      expect(typeof fresh.parseArgs).toBe('function');
    } finally {
      if (original !== undefined) argv.splice(1, 0, original);
    }
  });
});

describe('rotate-secret compiled bootstrap', () => {
  it('loads the compiled service, rotates and disposes the context', async () => {
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');

    const originalCwd = process.cwd();
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rotate-secret-'));
    const serviceDir = path.join(root, 'dist/modules/security/application');

    try {
      await fs.mkdir(serviceDir, { recursive: true });
      await fs.writeFile(
        path.join(root, 'package.json'),
        '{"type":"module"}\n',
      );
      await fs.writeFile(
        path.join(root, 'dist/app.module.js'),
        'export class AppModule {}\n',
      );
      await fs.writeFile(
        path.join(serviceDir, 'secret-rotation.service.js'),
        'export class SecretRotationService {}\n',
      );

      const rotate = vi.fn(async () => ({ version: 9 }));
      nest.appContext.get.mockReturnValue({ rotate, retire: vi.fn() });
      nest.appContext.close.mockClear();
      nest.createApplicationContext.mockClear();
      process.chdir(root);

      const io = streams();
      const code = await cli.runCli(['rotate', '--value', 'boot-secret'], io);

      expect(code).toBe(0);
      expect(nest.createApplicationContext).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'AppModule' }),
        { logger: false },
      );
      expect(rotate).toHaveBeenCalledWith('signing', 'boot-secret');
      expect(nest.appContext.close).toHaveBeenCalledTimes(1);
      expect(io.stdout.write).toHaveBeenCalledWith(
        'rotated signing version 9\n',
      );
      expect(io.stderr.write).not.toHaveBeenCalled();
    } finally {
      process.chdir(originalCwd);
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
