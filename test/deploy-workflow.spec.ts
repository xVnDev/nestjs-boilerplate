/**
 * @file Tests for the production deploy workflow (P10-02a/b/d).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const workflowPath = resolve(ROOT, '.github/workflows/deploy.yml');
const workflow = readFileSync(workflowPath, 'utf8');

function indexOfStep(name: string): number {
  return workflow.indexOf(name);
}

describe('deploy workflow (P10-02)', () => {
  it('uses the required runner and actions', () => {
    expect(workflow).toContain('runs-on: ubuntu-latest');
    expect(workflow).toContain('actions/checkout@v6');
    expect(workflow).toContain('actions/setup-node@v7');
    expect(workflow).toContain("node-version: 'lts/*'");
  });

  it('triggers on version tags and manual dispatch', () => {
    expect(workflow).toMatch(
      /push:\s*\n\s*tags:\s*\n\s*-\s*'v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+'/,
    );
    expect(workflow).toContain('workflow_dispatch:');
  });

  it('runs the full gate sequence in order', () => {
    const ordered = [
      'npm ci',
      'npm run lint',
      'npm run typecheck',
      'npm run test:unit',
      'npm run test:e2e',
      'npm run test:cov',
      'npm audit --omit=dev --audit-level=high',
      'docker build --target runtime',
      'docker push "${REGISTRY}/nestjs-ddd:${{ github.sha }}"',
      '      - name: Deploy',
    ];
    let last = -1;
    for (const token of ordered) {
      const idx = indexOfStep(token);
      expect(idx, `missing or out-of-order: ${token}`).toBeGreaterThan(last);
      last = idx;
    }
  });

  it('references credentials via secrets/env and contains no literal secret values', () => {
    expect(workflow).toContain('${{ secrets.');
    expect(workflow).not.toMatch(/password\s*[:=]\s*["']?[A-Za-z0-9_\-]{8,}/i);
    expect(workflow).not.toMatch(
      /token\s*[:=]\s*["']?(?!\$\{\{)[A-Za-z0-9_\-]{16,}/i,
    );
    expect(workflow).not.toMatch(/aws_secret_access_key\s*[:=]/i);
    expect(workflow).not.toMatch(/AKIA[0-9A-Z]{16}/);
    expect(workflow).not.toMatch(/-----BEGIN (RSA |EC )?PRIVATE KEY-----/);
  });

  it('does not pass secrets as docker build args', () => {
    const buildLines = workflow
      .split(/\r?\n/)
      .filter((line) => line.includes('--build-arg'));
    for (const line of buildLines) {
      expect(line).not.toMatch(/SECRET|PASSWORD|TOKEN|KEY/i);
    }
    expect(buildLines.join('\n')).toContain(
      'APP_VERSION=${{ github.ref_name }}',
    );
  });

  it('disables install lifecycle scripts and keeps secrets out of run blocks', () => {
    expect(workflow).toContain('npm ci --ignore-scripts');

    const secretLines = workflow
      .split(/\r?\n/)
      .filter((line) => line.includes('${{ secrets.'));
    expect(secretLines.length).toBeGreaterThan(0);
    for (const line of secretLines) {
      // Secrets may only be bound to `env:`/`with:` keys, never interpolated into a shell `run:` body.
      expect(line, `secret expanded outside env/with: ${line}`).toMatch(
        /^\s*[A-Za-z0-9_-]+:\s*\S/,
      );
    }
  });

  it('hardens deploy with protected environment and OIDC permissions', () => {
    expect(workflow).toMatch(/environment:\s*\n\s*name:\s*production/);
    expect(workflow).toMatch(/id-token:\s*write/);
    expect(workflow).toContain('permissions:');
    expect(workflow).toContain(
      'role-to-assume: ${{ secrets.AWS_DEPLOY_ROLE_ARN }}',
    );
    expect(workflow).not.toMatch(/AWS_ACCESS_KEY_ID/);
    expect(workflow).not.toMatch(/AWS_SECRET_ACCESS_KEY/);
  });

  it('exposes a parseable job graph for dry-run validation', () => {
    const load = vi.fn(() => workflow);
    const content = load();
    expect(load).toHaveBeenCalledTimes(1);

    // Minimal structural assertions (job graph) without a YAML runtime dep.
    expect(content).toMatch(/jobs:\s*\n\s*validate:/);
    expect(content).toMatch(/build-and-deploy:\s*\n\s*name:/);
    expect(content).toContain('needs: validate');
    expect(content).toContain('runs-on: ubuntu-latest');
  });
});
