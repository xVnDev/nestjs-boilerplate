import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROADMAP_FILE = 'roadmap.md';
export const COMPLIANCE_DOC_FILE = 'docs/security/compliance-mapping.md';

const ROADMAP_HEADING = '## 11. Security & Compliance Traceability';
const DOC_HEADING = '## Control mapping';
const REQUIRED_STANDARD_COLUMNS = [
  ['ISO 27001:2022', 'ISO 27001:2022'],
  ['OWASP ASVS 4.0 L2', 'OWASP ASVS 4.0'],
  ['HIPAA §164.312', 'HIPAA §164.312'],
  ['GDPR', 'GDPR'],
  ['Code location', 'Code location'],
];

/**
 * Strips markdown emphasis and collapses whitespace so roadmap and document
 * control names compare reliably.
 *
 * @param {string} value
 * @returns {string}
 */
export function normalizeControl(value) {
  return value.replace(/`/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Returns the body of a `##` section, stopping at the next `##` heading.
 *
 * @param {string} markdown
 * @param {string} heading
 * @returns {string}
 */
export function extractSection(markdown, heading) {
  const start = markdown.indexOf(heading);
  if (start === -1) return '';
  const lineEnd = markdown.indexOf('\n', start);
  if (lineEnd === -1) return '';
  const rest = markdown.slice(lineEnd + 1);
  const end = rest.search(/\n## /);
  return end === -1 ? rest : rest.slice(0, end);
}

function splitRow(line) {
  return line
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Parses the first markdown table in a section into row objects.
 *
 * @param {string} section
 * @returns {Array<Record<string, string>>}
 */
export function parseTable(section) {
  const lines = section
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|'));
  if (lines.length < 2) return [];

  const headers = splitRow(lines[0]);
  return lines
    .slice(2)
    .map(splitRow)
    .filter((cells) => cells.length === headers.length)
    .map((cells) =>
      Object.fromEntries(headers.map((header, index) => [header, cells[index]])),
    );
}

/**
 * @param {string} markdown
 * @returns {Array<Record<string, string>>}
 */
export function parseRoadmapControls(markdown) {
  return parseTable(extractSection(markdown, ROADMAP_HEADING));
}

/**
 * @param {string} markdown
 * @returns {Array<Record<string, string>>}
 */
export function parseDocControls(markdown) {
  return parseTable(extractSection(markdown, DOC_HEADING));
}

function isFilled(value) {
  const text = (value ?? '').trim();
  return text.length > 0 && !/^TBD$/i.test(text) && !/\bTBD\b/.test(text);
}

/**
 * Reconciles roadmap §11 against the compliance document.
 *
 * @param {string} roadmapMarkdown
 * @param {string} docMarkdown
 * @returns {{ ok: boolean, errors: string[], controls: string[] }}
 */
export function reconcileCompliance(roadmapMarkdown, docMarkdown) {
  const errors = [];
  const roadmapRows = parseRoadmapControls(roadmapMarkdown);
  const docRows = parseDocControls(docMarkdown);

  if (roadmapRows.length !== 9) {
    errors.push(`roadmap §11 must contain 9 controls, found ${roadmapRows.length}`);
  }
  if (docRows.length !== 9) {
    errors.push(`compliance doc must contain 9 controls, found ${docRows.length}`);
  }

  const expected = roadmapRows.map((row) => normalizeControl(row.Control ?? ''));
  const actual = docRows.map((row) => normalizeControl(row.Control ?? ''));
  const rowCount = Math.max(expected.length, actual.length);
  for (let index = 0; index < rowCount; index += 1) {
    if (expected[index] !== actual[index]) {
      errors.push(
        `control row ${index + 1} mismatch: roadmap "${expected[index] ?? ''}" vs doc "${actual[index] ?? ''}"`,
      );
    }
  }

  for (const [docColumn] of REQUIRED_STANDARD_COLUMNS) {
    if (docRows.some((row) => !(docColumn in row))) {
      errors.push(`missing column: ${docColumn}`);
    }
  }

  docRows.forEach((row, index) => {
    const label = normalizeControl(row.Control ?? `row ${index + 1}`);
    const missingCells = REQUIRED_STANDARD_COLUMNS.filter(
      ([docColumn]) => !isFilled(row[docColumn]),
    ).map(([docColumn]) => docColumn);
    if (missingCells.length > 0) {
      errors.push(`${label}: empty or TBD cell(s): ${missingCells.join(', ')}`);
    }
    if (!isFilled(row.Evidence)) {
      errors.push(`${label}: empty or TBD Evidence cell`);
    }

    const roadmapRow = roadmapRows[index];
    if (roadmapRow) {
      for (const [docColumn, roadmapColumn] of REQUIRED_STANDARD_COLUMNS) {
        if ((row[docColumn] ?? '').trim() !== (roadmapRow[roadmapColumn] ?? '').trim()) {
          errors.push(`${label}: ${docColumn} does not match roadmap §11`);
        }
      }
    }
  });

  return { ok: errors.length === 0, errors, controls: actual };
}

/**
 * Reads the committed files and reconciles them.
 *
 * @param {{ root?: string, readFile?: typeof readFileSync, writer?: Pick<Console, 'log' | 'error'> }} [options]
 * @returns {{ ok: boolean, errors: string[], controls: string[] }}
 */
export function runComplianceCheck({
  root = process.cwd(),
  readFile = readFileSync,
  writer = console,
} = {}) {
  const roadmap = readFile(resolve(root, ROADMAP_FILE), 'utf8');
  const doc = readFile(resolve(root, COMPLIANCE_DOC_FILE), 'utf8');
  const result = reconcileCompliance(roadmap, doc);

  if (result.ok) {
    writer.log(`compliance:check OK — ${result.controls.length} controls reconciled.`);
  } else {
    writer.error('compliance:check failed:');
    result.errors.forEach((error) => writer.error(` - ${error}`));
  }

  return result;
}

/**
 * CLI entry point. Returns the process exit code.
 *
 * @param {{ root?: string, readFile?: typeof readFileSync, writer?: Pick<Console, 'log' | 'error'> }} [options]
 * @returns {number}
 */
export function main({ root, readFile, writer } = {}) {
  try {
    return runComplianceCheck({ root, readFile, writer }).ok ? 0 : 1;
  } catch (error) {
    const target = writer ?? console;
    target.error(
      `compliance:check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  process.exitCode = main();
}
