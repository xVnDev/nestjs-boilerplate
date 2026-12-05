import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const SCRIPT_URL = new URL('./check-compliance.mjs', import.meta.url).href;
const compliance = await import(SCRIPT_URL);

const ROOT = resolve(import.meta.dirname, '..');
const readRepo = (relative: string): string =>
  readFileSync(resolve(ROOT, relative), 'utf8');

const ROADMAP = readRepo('roadmap.md');
const DOC = readRepo('docs/security/compliance-mapping.md');

function mutateRow(
  markdown: string,
  control: string,
  mutateCells: (cells: string[]) => string[],
): string {
  return markdown
    .split('\n')
    .map((line) => {
      if (!line.startsWith('|') || !line.includes(control)) return line;
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());
      return `| ${mutateCells(cells).join(' | ')} |`;
    })
    .join('\n');
}

describe('compliance reconciliation', () => {
  it('passes on the committed roadmap and document', () => {
    const result = compliance.reconcileCompliance(ROADMAP, DOC);

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.controls).toHaveLength(9);
  });

  it('fails when a control row is missing', () => {
    const withoutRow = DOC.split('\n')
      .filter((line) => !line.includes('Dependency & SAST pipelines'))
      .join('\n');
    const result = compliance.reconcileCompliance(ROADMAP, withoutRow);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('9 controls');
  });

  it('fails when a standards cell is TBD or empty', () => {
    const withTbd = mutateRow(DOC, 'Native security headers', (cells) =>
      cells.map((cell, index) => (index === 1 ? 'TBD' : cell)),
    );
    const withEmpty = mutateRow(DOC, 'Native security headers', (cells) =>
      cells.map((cell, index) => (index === 1 ? '' : cell)),
    );

    expect(compliance.reconcileCompliance(ROADMAP, withTbd).ok).toBe(false);
    expect(compliance.reconcileCompliance(ROADMAP, withEmpty).ok).toBe(false);
  });

  it('fails when the evidence cell is TBD or empty', () => {
    const withTbd = mutateRow(DOC, 'Audit logging + secrets rotation', (cells) =>
      cells.map((cell, index) => (index === 6 ? 'TBD' : cell)),
    );
    const withEmpty = mutateRow(DOC, 'Audit logging + secrets rotation', (cells) =>
      cells.map((cell, index) => (index === 6 ? '' : cell)),
    );

    expect(compliance.reconcileCompliance(ROADMAP, withTbd).ok).toBe(false);
    expect(compliance.reconcileCompliance(ROADMAP, withEmpty).ok).toBe(false);
  });

  it('fails when a standard reference drifts from the roadmap', () => {
    const drifted = mutateRow(DOC, 'Native security headers', (cells) =>
      cells.map((cell, index) => (index === 1 ? 'A.8.99' : cell)),
    );
    const result = compliance.reconcileCompliance(ROADMAP, drifted);

    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('does not match roadmap §11');
  });

  it('fails when the roadmap or document table is absent', () => {
    const result = compliance.reconcileCompliance('', '');

    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('runs the check through an injected filesystem reader', () => {
    const readFile = vi.fn((path: string) =>
      path.endsWith('roadmap.md') ? ROADMAP : DOC,
    );
    const writer = { log: vi.fn(), error: vi.fn() };

    const result = compliance.runComplianceCheck({ root: ROOT, readFile, writer });

    expect(result.ok).toBe(true);
    expect(readFile).toHaveBeenCalledTimes(2);
    expect(writer.log).toHaveBeenCalledWith(
      'compliance:check OK — 9 controls reconciled.',
    );
    expect(writer.error).not.toHaveBeenCalled();
  });

  it('returns exit code 0 for a valid tree and 1 for errors', () => {
    const successWriter = { log: vi.fn(), error: vi.fn() };
    const failingWriter = { log: vi.fn(), error: vi.fn() };

    expect(
      compliance.main({
        root: ROOT,
        readFile: (path: string) =>
          path.endsWith('roadmap.md') ? ROADMAP : DOC,
        writer: successWriter,
      }),
    ).toBe(0);

    expect(
      compliance.main({
        root: ROOT,
        readFile: () => '',
        writer: failingWriter,
      }),
    ).toBe(1);
    expect(failingWriter.error).toHaveBeenCalled();
  });

  it('returns exit code 1 when a file cannot be read', () => {
    const writer = { log: vi.fn(), error: vi.fn() };
    const readFile = vi.fn(() => {
      throw new Error('missing file');
    });

    expect(compliance.main({ root: ROOT, readFile, writer })).toBe(1);
    expect(writer.error).toHaveBeenCalledWith(
      'compliance:check failed: missing file',
    );
  });
});
