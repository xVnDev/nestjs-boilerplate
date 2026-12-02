/**
 * @file Unit tests for the secrets-rotation CLI.
 */

import { describe, expect, it, vi } from 'vitest';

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
});
