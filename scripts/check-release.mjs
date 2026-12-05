import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  COMPLIANCE_DOC_FILE,
  ROADMAP_FILE,
  reconcileCompliance,
} from './check-compliance.mjs';

export const RELEASE_VERSION = '1.0.0';
export const RELEASE_TAG = 'v1.0.0';

const VERSION_BADGE_RE =
  /!\[version\]\(https:\/\/img\.shields\.io\/badge\/version-([^-)]+)-blue\)/;
const CHANGELOG_RELEASE_RE = /^## \[1\.0\.0\] - (\d{4}-\d{2}-\d{2})$/m;
const SCANNED_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.hbs',
  '.txt',
  '.example',
]);

const SECRET_PATTERNS = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['AWS access key', /AKIA[0-9A-Z]{16}/],
  ['GitHub token', /gh[pousr]_[A-Za-z0-9]{36,}/],
  ['Slack token', /xox[baprs]-[A-Za-z0-9-]{10,}/],
  ['Stripe live key', /sk_live_[A-Za-z0-9]{16,}/],
];

/**
 * Returns the names of secret-like patterns found in a file body.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function findSecrets(content) {
  return SECRET_PATTERNS.filter(([, pattern]) => pattern.test(content)).map(
    ([name]) => name,
  );
}

function isScannable(file) {
  return SCANNED_EXTENSIONS.has(extname(file).toLowerCase());
}

/**
 * Verifies every invariant required before the `v1.0.0` tag may be created.
 *
 * @param {{
 *   root?: string,
 *   readFile?: typeof readFileSync,
 *   execFile?: typeof execFileSync,
 *   listFiles?: () => string[],
 *   runTests?: () => void,
 *   writer?: Pick<Console, 'log' | 'error'>,
 * }} [options]
 * @returns {{ ok: boolean, errors: string[], checks: string[] }}
 */
export function checkRelease({
  root = process.cwd(),
  readFile = readFileSync,
  execFile = execFileSync,
  listFiles,
  runTests,
  writer = console,
} = {}) {
  const errors = [];
  const checks = [];

  const pkg = JSON.parse(readFile(resolve(root, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFile(resolve(root, 'package-lock.json'), 'utf8'));
  const readme = readFile(resolve(root, 'README.md'), 'utf8');
  const changelog = readFile(resolve(root, 'CHANGELOG.md'), 'utf8');

  if (pkg.version === RELEASE_VERSION) {
    checks.push(`package.json version is ${RELEASE_VERSION}`);
  } else {
    errors.push(`package.json version is ${pkg.version}, expected ${RELEASE_VERSION}`);
  }

  if (lock.version === pkg.version && lock.packages?.['']?.version === pkg.version) {
    checks.push('package-lock.json version matches package.json');
  } else {
    errors.push('package-lock.json version does not match package.json');
  }

  const badgeVersion = readme.match(VERSION_BADGE_RE)?.[1];
  if (badgeVersion === pkg.version) {
    checks.push('README badge matches package.json');
  } else {
    errors.push(
      `README badge version is ${badgeVersion ?? 'missing'}, expected ${pkg.version}`,
    );
  }

  if (CHANGELOG_RELEASE_RE.test(changelog)) {
    checks.push(`CHANGELOG.md has a dated ${RELEASE_VERSION} section`);
  } else {
    errors.push(`CHANGELOG.md is missing a dated ${RELEASE_VERSION} section`);
  }

  const roadmap = readFile(resolve(root, ROADMAP_FILE), 'utf8');
  const complianceDoc = readFile(resolve(root, COMPLIANCE_DOC_FILE), 'utf8');
  const compliance = reconcileCompliance(roadmap, complianceDoc);
  if (compliance.ok) {
    checks.push('compliance mapping reconciles all roadmap §11 controls');
  } else {
    errors.push(...compliance.errors.map((error) => `compliance: ${error}`));
  }

  const existingTag = execFile('git', ['tag', '--list', RELEASE_TAG], {
    encoding: 'utf8',
  }).trim();
  if (existingTag === '') {
    checks.push(`${RELEASE_TAG} tag does not exist yet`);
  } else {
    errors.push(
      `${RELEASE_TAG} tag already exists; release tagging is not idempotent`,
    );
  }

  for (const script of ['test:cov', 'test:e2e', 'compliance:check']) {
    if (pkg.scripts?.[script]) {
      checks.push(`npm script ${script} is wired`);
    } else {
      errors.push(`npm script ${script} is missing`);
    }
  }

  const trackedFiles =
    listFiles ??
    (() =>
      execFile('git', ['ls-files'], { encoding: 'utf8' })
        .split(/\r?\n/)
        .filter(Boolean));
  let scanned = 0;
  for (const file of trackedFiles()) {
    if (!isScannable(file)) continue;
    scanned += 1;
    const secrets = findSecrets(readFile(resolve(root, file), 'utf8'));
    for (const secret of secrets) {
      errors.push(`${file} contains a ${secret}`);
    }
  }
  checks.push(`no secret patterns found in ${scanned} tracked text files`);

  if (runTests) {
    try {
      runTests();
      checks.push('unit, coverage and E2E suites passed');
    } catch (error) {
      errors.push(
        `test run failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (errors.length === 0) {
    writer.log('release:check OK');
    checks.forEach((check) => writer.log(` - ${check}`));
  } else {
    writer.error('release:check failed:');
    errors.forEach((error) => writer.error(` - ${error}`));
  }

  return { ok: errors.length === 0, errors, checks };
}

/**
 * CLI entry point. Returns the process exit code.
 *
 * @param {{ root?: string, readFile?: typeof readFileSync, execFile?: typeof execFileSync, listFiles?: () => string[], runTests?: () => void, writer?: Pick<Console, 'log' | 'error'> }} [options]
 * @returns {number}
 */
export function main({ root, readFile, execFile, listFiles, runTests, writer } = {}) {
  try {
    return checkRelease({ root, readFile, execFile, listFiles, runTests, writer })
      .ok
      ? 0
      : 1;
  } catch (error) {
    const target = writer ?? console;
    target.error(
      `release:check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const shouldRunTests = process.argv.includes('--run-tests');
  process.exitCode = main({
    runTests: shouldRunTests
      ? () => {
          execFileSync(npm, ['run', 'test:cov'], { stdio: 'inherit' });
          execFileSync(npm, ['run', 'test:e2e'], { stdio: 'inherit' });
        }
      : undefined,
  });
}
