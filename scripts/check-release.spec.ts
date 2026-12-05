import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const SCRIPT_URL = new URL('./check-release.mjs', import.meta.url).href;
const release = await import(SCRIPT_URL);

const ROOT = resolve(import.meta.dirname, '..');
const readRepo = (relative: string): string =>
  readFileSync(resolve(ROOT, relative), 'utf8');

const BASE_FILES: Record<string, string> = {
  'package.json': readRepo('package.json'),
  'package-lock.json': readRepo('package-lock.json'),
  'README.md': readRepo('README.md'),
  'CHANGELOG.md': readRepo('CHANGELOG.md'),
  'roadmap.md': readRepo('roadmap.md'),
  'docs/security/compliance-mapping.md': readRepo(
    'docs/security/compliance-mapping.md',
  ),
};

function makeReader(overrides: Record<string, string> = {}) {
  const files = { ...BASE_FILES, ...overrides };
  return vi.fn((path: string) => {
    const key = Object.keys(files).find((candidate) =>
      path.replace(/\\/g, '/').endsWith(candidate),
    );
    if (!key) throw new Error(`unexpected read: ${path}`);
    return files[key];
  });
}

const noTags = vi.fn(() => '');

function options(overrides: Record<string, string> = {}) {
  const listFiles = vi.fn(() => ['README.md']);
  return {
    root: ROOT,
    readFile: makeReader(overrides),
    execFile: noTags,
    listFiles,
    writer: { log: vi.fn(), error: vi.fn() },
    listFilesMock: listFiles,
  };
}

describe('release verification', () => {
  it('passes on a clean release tree with no v1.0.0 tag', () => {
    const { listFilesMock, ...input } = options();
    const result = release.checkRelease(input);

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks).toContain('package.json version is 1.0.0');
    expect(result.checks).toContain('README badge matches package.json');
    expect(result.checks).toContain('v1.0.0 tag does not exist yet');
    expect(listFilesMock).toHaveBeenCalled();
  });

  it('fails when the package version is not 1.0.0', () => {
    const pkg = JSON.parse(BASE_FILES['package.json']);
    pkg.version = '1.0.1';
    const { listFilesMock, ...input } = options({
      'package.json': JSON.stringify(pkg),
    });
    const result = release.checkRelease(input);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('expected 1.0.0');
    expect(listFilesMock).toHaveBeenCalled();
  });

  it('fails when the release tag already exists', () => {
    const { listFilesMock, ...input } = options();
    input.execFile = vi.fn(() => 'v1.0.0\n');
    const result = release.checkRelease(input);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('already exists');
    expect(listFilesMock).toHaveBeenCalled();
  });

  it('fails when a tracked file contains a leaked secret', () => {
    const { listFilesMock, ...input } = options({
      'src/leak.ts': `const key = "${['AKIA', 'IOSFODNN7EXAMPLE'].join('')}";`,
    });
    listFilesMock.mockReturnValue(['README.md', 'src/leak.ts']);
    const result = release.checkRelease(input);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('AWS access key');
  });

  it('fails when the compliance mapping is not reconciled', () => {
    const { listFilesMock, ...input } = options({
      'docs/security/compliance-mapping.md': '# empty',
    });
    const result = release.checkRelease(input);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('compliance:');
    expect(listFilesMock).toHaveBeenCalled();
  });

  it('records a failed unit or E2E run when --run-tests is requested', () => {
    const { listFilesMock, ...input } = options();
    const result = release.checkRelease({
      ...input,
      runTests: () => {
        throw new Error('e2e red');
      },
    });

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('e2e red');
    expect(listFilesMock).toHaveBeenCalled();
  });

  it('returns exit code 0 on success and 1 on failure', () => {
    const success = options();
    const successResult = release.main({
      root: success.root,
      readFile: success.readFile,
      execFile: success.execFile,
      listFiles: success.listFiles,
      writer: success.writer,
    });
    expect(successResult).toBe(0);

    const failure = options();
    const failureResult = release.main({
      root: failure.root,
      readFile: failure.readFile,
      execFile: vi.fn(() => 'v1.0.0'),
      listFiles: failure.listFiles,
      writer: failure.writer,
    });
    expect(failureResult).toBe(1);
  });

  it('returns exit code 1 when a required file cannot be read', () => {
    const writer = { log: vi.fn(), error: vi.fn() };
    const result = release.main({
      root: ROOT,
      readFile: () => {
        throw new Error('missing package.json');
      },
      execFile: noTags,
      writer,
    });

    expect(result).toBe(1);
    expect(writer.error).toHaveBeenCalledWith(
      'release:check failed: missing package.json',
    );
  });

  it('detects each supported secret pattern', () => {
    const privateKey = ['-----BEGIN RSA PRIVATE KEY', '-----'].join('');
    const awsKey = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
    const githubToken = ['ghp', '_', 'a'.repeat(36)].join('');
    const slackToken = ['xoxb', '-', '1234567890-abcdef'].join('');
    const stripeKey = ['sk', '_live_1234567890abcdef'].join('');

    expect(release.findSecrets(privateKey)).toEqual(['private key']);
    expect(release.findSecrets(awsKey)).toEqual(['AWS access key']);
    expect(release.findSecrets(githubToken)).toEqual(['GitHub token']);
    expect(release.findSecrets(slackToken)).toEqual(['Slack token']);
    expect(release.findSecrets(stripeKey)).toEqual(['Stripe live key']);
    expect(release.findSecrets('nothing sensitive')).toEqual([]);
  });
});
