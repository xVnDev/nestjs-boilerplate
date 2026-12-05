import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..', '..');
const DOC_PATH = resolve(ROOT, 'docs', 'security', 'compliance-mapping.md');
const ROADMAP_PATH = resolve(ROOT, 'roadmap.md');

const REQUIRED_COLUMNS = [
  'Control',
  'ISO 27001:2022',
  'OWASP ASVS 4.0 L2',
  'HIPAA §164.312',
  'GDPR',
  'Code location',
  'Evidence',
] as const;

type Row = Record<string, string>;

const normalize = (value: string): string =>
  value
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function extractSection(markdown: string, heading: RegExp): string {
  const match = heading.exec(markdown);
  if (!match) throw new Error(`Heading not found: ${heading}`);
  const rest = markdown.slice(match.index);
  const next = rest.indexOf('\n## ', match[0].length);
  return next === -1 ? rest : rest.slice(0, next);
}

function parseTable(section: string): Row[] {
  const lines = section
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|'));
  if (lines.length < 2) return [];

  const headers = lines[0]
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());
  const rows: Row[] = [];
  for (const line of lines.slice(2)) {
    const cells = line
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim());
    if (cells.length !== headers.length) continue;
    rows.push(Object.fromEntries(headers.map((header, i) => [header, cells[i]])));
  }
  return rows;
}

function roadmapControls(): Row[] {
  const roadmap = readFileSync(ROADMAP_PATH, 'utf8');
  return parseTable(extractSection(roadmap, /^## 11\. Security & Compliance Traceability/m));
}

function docRows(): Row[] {
  const doc = readFileSync(DOC_PATH, 'utf8');
  return parseTable(extractSection(doc, /^## Control mapping/m));
}

describe('release version consistency', () => {
  it('keeps package.json and the lockfile on the same version', () => {
    const pkg = JSON.parse(
      readFileSync(resolve(ROOT, 'package.json'), 'utf8'),
    ) as { version: string };
    const lock = JSON.parse(
      readFileSync(resolve(ROOT, 'package-lock.json'), 'utf8'),
    ) as { version: string; packages: Record<string, { version?: string }> };

    expect(pkg.version).toBe('1.0.0');
    expect(lock.version).toBe(pkg.version);
    expect(lock.packages['']?.version).toBe(pkg.version);
  });

  it('documents the release version in CHANGELOG.md', () => {
    const changelog = readFileSync(resolve(ROOT, 'CHANGELOG.md'), 'utf8');

    expect(changelog).toMatch(
      /^## \[1\.0\.0\] - \d{4}-\d{2}-\d{2}$/m,
    );
  });

  it('keeps the README version badge in sync with package.json', () => {
    const pkg = JSON.parse(
      readFileSync(resolve(ROOT, 'package.json'), 'utf8'),
    ) as { version: string };
    const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8');
    const badge = readme.match(
      /!\[version\]\(https:\/\/img\.shields\.io\/badge\/version-([^-)]+)-blue\)/,
    );

    expect(badge?.[1]).toBe(pkg.version);
    expect(readme).toContain('must always track the `version` field in `package.json`');
  });

  it('does not advertise the retired release candidate anywhere in docs', () => {
    const markdownFiles: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry.endsWith('.md')) markdownFiles.push(full);
      }
    };
    walk(resolve(ROOT, 'docs'));

    const files = [
      resolve(ROOT, 'README.md'),
      resolve(ROOT, 'CHANGELOG.md'),
      resolve(ROOT, 'SECURITY.md'),
      ...markdownFiles,
    ];

    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).not.toContain('1.0.0-rc.0');
    }
  });
});

describe('compliance mapping document', () => {
  it('contains every control from roadmap §11 exactly once', () => {
    const expected = roadmapControls().map((row) => normalize(row.Control));
    const actual = docRows().map((row) => normalize(row.Control));

    expect(expected).toHaveLength(9);
    expect(actual).toEqual(expected);
  });

  it('exposes all required traceability columns', () => {
    const doc = readFileSync(DOC_PATH, 'utf8');
    const section = extractSection(doc, /^## Control mapping/m);
    const headerLine = section
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.startsWith('|'));
    expect(headerLine).toBeDefined();

    for (const column of REQUIRED_COLUMNS) {
      expect(headerLine).toContain(column);
    }
  });

  it('cites ISO 27001:2022 evidence in every row', () => {
    const rows = docRows();

    for (const row of rows) {
      expect(row.Evidence).toContain('ISO evidence:');
      expect(row.Evidence).not.toContain('TBD');

      const citedPaths = [...row.Evidence.matchAll(/`([^`]+)`/g)]
        .map((match) => match[1])
        .filter((token) =>
          /^(src|test|scripts|docs)\/|^\.github\//.test(token),
        );
      expect(citedPaths.length).toBeGreaterThan(0);
      for (const cited of citedPaths) {
        expect(existsSync(resolve(ROOT, cited)), cited).toBe(true);
      }
    }
  });

  it('cites OWASP ASVS 4.0 L2 evidence in every row', () => {
    const rows = docRows();

    for (const row of rows) {
      expect(row['OWASP ASVS 4.0 L2']).toMatch(/^V\d+\.\d+/);
      expect(row.Evidence).toContain('ASVS L2 evidence:');

      const citedPaths = [...row.Evidence.matchAll(/`([^`]+)`/g)]
        .map((match) => match[1])
        .filter((token) =>
          /^(src|test|scripts|docs)\/|^\.github\//.test(token),
        );
      for (const cited of citedPaths) {
        expect(existsSync(resolve(ROOT, cited)), cited).toBe(true);
      }
    }
  });

  it('cites HIPAA §164.312 and GDPR Art. 32 evidence in every row', () => {
    const rows = docRows();

    for (const row of rows) {
      expect(row['HIPAA §164.312']).not.toBe('');
      expect(row.GDPR).toMatch(/^Art\. 32\(1\)\([a-d]\)$/);
      expect(row.Evidence).toContain('HIPAA/GDPR evidence:');
      expect(row.Evidence).not.toContain('TBD');

      const citedPaths = [...row.Evidence.matchAll(/`([^`]+)`/g)]
        .map((match) => match[1])
        .filter((token) =>
          /^(src|test|scripts|docs)\/|^\.github\//.test(token),
        );
      for (const cited of citedPaths) {
        expect(existsSync(resolve(ROOT, cited)), cited).toBe(true);
      }
    }
  });

  it('records residual gaps instead of silently claiming completeness', () => {
    const doc = readFileSync(DOC_PATH, 'utf8');
    const section = extractSection(doc, /^## Residual gaps & waivers/m);

    expect(section).toContain('| Gap | Owner | Risk | Mitigation | Status |');
    expect(section).toContain('Accepted');
    expect(section).toContain('Open');
    expect(section).not.toContain('TBD');
  });

  it('keeps the standard references verbatim from roadmap §11', () => {
    const expected = roadmapControls();
    const actual = docRows();
    const standards: Array<[docColumn: string, roadmapColumn: string]> = [
      ['ISO 27001:2022', 'ISO 27001:2022'],
      ['OWASP ASVS 4.0 L2', 'OWASP ASVS 4.0'],
      ['HIPAA §164.312', 'HIPAA §164.312'],
      ['GDPR', 'GDPR'],
      ['Code location', 'Code location'],
    ];

    for (const [docColumn, roadmapColumn] of standards) {
      expect(actual.map((row) => row[docColumn])).toEqual(
        expected.map((row) => row[roadmapColumn]),
      );
    }
  });
});
