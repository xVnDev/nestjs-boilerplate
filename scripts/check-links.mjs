import { join } from 'node:path';
import { collectBrokenMarkdownLinks, collectMarkdownFiles } from './markdown-link-utils.mjs';

const ROOT = process.cwd();

const files = [
  ...['README.md', 'SECURITY.md', 'CHANGELOG.md'].map((f) => join(ROOT, f)),
  ...collectMarkdownFiles(join(ROOT, '.opencode', 'plans')),
];

const broken = collectBrokenMarkdownLinks(files, { root: ROOT });

if (broken.length > 0) {
  for (const item of broken) {
    if (item.reason === 'missing-file') console.error(`Missing file: ${item.file}`);
    else console.error(`Broken link in ${item.file}: ${item.target}`);
  }
  process.exit(1);
}

console.log('All links OK');
