import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * Collect markdown files recursively.
 *
 * @param {string} dir - Directory to scan.
 * @returns {string[]} Markdown file paths.
 */
export function collectMarkdownFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectMarkdownFiles(full));
    else if (entry.endsWith('.md')) out.push(full);
  }
  return out;
}

/**
 * Extract raw markdown link targets from inline `[label](target)` links.
 *
 * @param {string} content - Markdown content.
 * @returns {string[]} Link targets.
 */
export function extractMarkdownLinkTargets(content) {
  const targets = [];
  let i = 0;
  while (i < content.length) {
    const openBracket = content.indexOf('[', i);
    if (openBracket === -1) break;
    const closeBracket = content.indexOf(']', openBracket + 1);
    if (closeBracket === -1) break;
    if (content[closeBracket + 1] !== '(') {
      i = openBracket + 1;
      continue;
    }
    const closeParen = content.indexOf(')', closeBracket + 2);
    if (closeParen === -1) {
      i = closeBracket + 1;
      continue;
    }
    const target = content.slice(closeBracket + 2, closeParen).trim();
    if (target.length > 0) targets.push(target);
    i = closeParen + 1;
  }
  return targets;
}

/**
 * Returns true for external links and in-document anchors.
 *
 * @param {string} target - Markdown link target.
 * @returns {boolean} Whether the link should be skipped.
 */
export function isExternalMarkdownLink(target) {
  return /^[a-z]+:/i.test(target) || target.startsWith('#');
}

/**
 * Collect broken local markdown links.
 *
 * @param {string[]} files - Markdown file paths (absolute or relative to root).
 * @param {{ root?: string }} [options] - Resolution options.
 * @returns {{ file: string, target: string | null, reason: 'missing-file' | 'broken-link' }[]} Broken link records.
 */
export function collectBrokenMarkdownLinks(files, { root = process.cwd() } = {}) {
  const broken = [];
  for (const file of files) {
    const abs = resolve(root, file);
    if (!existsSync(abs)) {
      broken.push({ file, target: null, reason: 'missing-file' });
      continue;
    }
    const content = readFileSync(abs, 'utf8');
    for (const raw of extractMarkdownLinkTargets(content)) {
      if (isExternalMarkdownLink(raw)) continue;
      const [pathPart] = raw.split('#');
      if (!pathPart) continue;
      const target = resolve(dirname(abs), pathPart);
      if (!existsSync(target)) broken.push({ file, target: raw, reason: 'broken-link' });
    }
  }
  return broken;
}
