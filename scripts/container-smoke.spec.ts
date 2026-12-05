/**
 * @file Unit tests for the container smoke script (P10-01d).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const execFileSync = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({
  execFileSync,
}));

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore runtime .mjs script has no declaration file
const smokeMod = (await import('./container-smoke.mjs')) as {
  assertNoSecretMarkerInImage: (image: string, secretMarker: string) => void;
  isMainModule: (argv1?: string) => boolean;
  parseArgs: (argv: string[]) => {
    image: string;
    envFile: string;
    secretMarker: string;
    port: string;
  };
  smoke: (options: {
    image: string;
    envFile: string;
    secretMarker: string;
    port: string;
  }) => void;
};

const { assertNoSecretMarkerInImage, isMainModule, parseArgs, smoke } = smokeMod;

describe('container-smoke', () => {
  beforeEach(() => {
    execFileSync.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parseArgs reads supported flags', () => {
    expect(
      parseArgs([
        '--image',
        'img:1',
        '--env-file',
        '.env.x',
        '--secret-marker',
        'MARK',
        '--port',
        '4000',
      ]),
    ).toEqual({
      image: 'img:1',
      envFile: '.env.x',
      secretMarker: 'MARK',
      port: '4000',
    });
  });

  it('isMainModule detects direct execution', () => {
    expect(isMainModule('/app/scripts/container-smoke.mjs')).toBe(true);
    expect(isMainModule('/app/scripts/other.mjs')).toBe(false);
    expect(isMainModule(undefined)).toBe(false);
  });

  it('assertNoSecretMarkerInImage passes when marker is absent', () => {
    execFileSync
      .mockReturnValueOnce('IMAGE history without secrets')
      .mockReturnValueOnce('[{"Config":{"Env":["NODE_ENV=production"]}}]');

    expect(() =>
      assertNoSecretMarkerInImage('nestjs-ddd:local', 'SUPER_SECRET'),
    ).not.toThrow();

    expect(execFileSync).toHaveBeenNthCalledWith(
      1,
      'docker',
      ['history', '--no-trunc', 'nestjs-ddd:local'],
      expect.any(Object),
    );
    expect(execFileSync).toHaveBeenNthCalledWith(
      2,
      'docker',
      ['inspect', 'nestjs-ddd:local'],
      expect.any(Object),
    );
  });

  it('assertNoSecretMarkerInImage fails when marker leaks into image metadata', () => {
    execFileSync
      .mockReturnValueOnce('history ok')
      .mockReturnValueOnce('contains SUPER_SECRET marker');

    expect(() =>
      assertNoSecretMarkerInImage('nestjs-ddd:local', 'SUPER_SECRET'),
    ).toThrow(/Secret marker/);
  });

  it('smoke builds, runs, health-checks, curls and cleans up', () => {
    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('inspect -f {{.State.Health.Status}}')) return 'healthy\n';
      if (joined.startsWith('curl ')) return '{"status":"ok"}';
      if (joined.startsWith('docker rm')) return 'removed';
      return '';
    });

    smoke({
      image: 'nestjs-ddd:local',
      envFile: '.env.production.example',
      secretMarker: 'SUPER_SECRET',
      port: '3000',
    });

    const calls = execFileSync.mock.calls.map((call: unknown[]) => {
      const [cmd, args] = call as [string, string[]];
      return `${cmd} ${args.join(' ')}`;
    });
    expect(calls.some((c: string) => c.includes('docker build --target runtime'))).toBe(true);
    expect(calls.some((c: string) => c.includes('docker run -d --rm --name'))).toBe(true);
    expect(calls.some((c: string) => c.includes('curl -fsS http://127.0.0.1:3000/health'))).toBe(true);
    expect(calls.some((c: string) => c.includes('docker rm -f'))).toBe(true);
  });

  it('smoke cleans up on failure', () => {
    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('{{.State.Health.Status}}')) return 'healthy\n';
      if (joined.startsWith('curl ')) throw new Error('curl failed');
      if (joined.startsWith('docker rm')) return 'removed';
      return '';
    });

    expect(() =>
      smoke({
        image: 'nestjs-ddd:local',
        envFile: '.env.production.example',
        secretMarker: 'SUPER_SECRET',
        port: '3000',
      }),
    ).toThrow(/curl failed/);

    const calls = execFileSync.mock.calls.map((call: unknown[]) => {
      const [cmd, args] = call as [string, string[]];
      return `${cmd} ${args.join(' ')}`;
    });
    expect(calls.some((c: string) => c.startsWith('docker rm -f'))).toBe(true);
  });

  it('parseArgs keeps defaults and ignores unknown flags', () => {
    const defaults = {
      image: 'nestjs-ddd:local',
      envFile: '.env.production.example',
      secretMarker: 'replace_me_',
      port: '3000',
    };
    expect(parseArgs([])).toEqual(defaults);
    expect(parseArgs(['--unknown', 'value'])).toEqual(defaults);
  });

  it('smoke retries the health probe until the container is healthy', () => {
    const wait = vi
      .spyOn(Atomics, 'wait')
      .mockReturnValue('timed-out');
    let healthChecks = 0;

    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('{{.State.Health.Status}}')) {
        healthChecks += 1;
        if (healthChecks === 1) throw new Error('container not ready');
        return 'healthy\n';
      }
      if (joined.startsWith('curl ')) return '{"status":"ok"}';
      if (joined.startsWith('docker rm')) return 'removed';
      return '';
    });

    smoke({
      image: 'nestjs-ddd:local',
      envFile: '.env.production.example',
      secretMarker: 'SUPER_SECRET',
      port: '3000',
    });

    expect(healthChecks).toBe(2);
    expect(wait).toHaveBeenCalledTimes(1);
  });

  it('smoke fails when the container never becomes healthy', () => {
    vi.spyOn(Atomics, 'wait').mockReturnValue('timed-out');
    let healthChecks = 0;

    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('{{.State.Health.Status}}')) {
        healthChecks += 1;
        return 'starting\n';
      }
      if (joined.startsWith('docker rm')) return 'removed';
      return '';
    });

    expect(() =>
      smoke({
        image: 'nestjs-ddd:local',
        envFile: '.env.production.example',
        secretMarker: 'SUPER_SECRET',
        port: '3000',
      }),
    ).toThrow(/did not become healthy/);

    expect(healthChecks).toBe(30);
  });

  it('smoke fails when the health payload is unexpected', () => {
    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('{{.State.Health.Status}}')) return 'healthy\n';
      if (joined.startsWith('curl ')) return '{"status":"down"}';
      if (joined.startsWith('docker rm')) return 'removed';
      return '';
    });

    expect(() =>
      smoke({
        image: 'nestjs-ddd:local',
        envFile: '.env.production.example',
        secretMarker: 'SUPER_SECRET',
        port: '3000',
      }),
    ).toThrow(/Unexpected health response/);
  });

  it('smoke does not mask the original error when cleanup fails', () => {
    execFileSync.mockImplementation((cmd: unknown, args: unknown) => {
      const joined = [cmd as string, ...(args as string[])].join(' ');
      if (joined.startsWith('docker build')) return 'built';
      if (joined.startsWith('docker history')) return 'history clean';
      if (joined.startsWith('docker inspect nestjs-ddd:local')) return 'inspect clean';
      if (joined.startsWith('docker run')) return 'container-id';
      if (joined.includes('{{.State.Health.Status}}')) return 'healthy\n';
      if (joined.startsWith('curl ')) throw new Error('curl failed');
      if (joined.startsWith('docker rm')) throw new Error('rm failed');
      return '';
    });

    expect(() =>
      smoke({
        image: 'nestjs-ddd:local',
        envFile: '.env.production.example',
        secretMarker: 'SUPER_SECRET',
        port: '3000',
      }),
    ).toThrow(/curl failed/);
  });
});
