// Print Maestro `-e NAME=value` arguments (NUL-separated) for one language: every name in
// e2e/strings.json mapped to the app's own string for that i18n key in src/i18n/locales/<lang>.json.
// The flows select by these names, so one flow runs in English and in Arabic, and a copy change in
// the app moves the test along with it. Values are regular expressions (Maestro matches text as a
// regex), so they are escaped, and i18next's {{placeholders}} match anything.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const lang = process.argv[2];
if (!['en', 'ar'].includes(lang)) throw new Error(`language must be en or ar, got ${lang}`);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const names = JSON.parse(readFileSync(join(here, '..', 'strings.json'), 'utf8'));
const locale = JSON.parse(readFileSync(join(root, 'src', 'i18n', 'locales', `${lang}.json`), 'utf8'));

const lookup = (key) => key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), locale);
const escape = (text) =>
  text
    .split(/\{\{[^}]+\}\}/)
    .map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
    .replace(/\n/g, '[\\s\\S]*');

const args = [];
const missing = [];
for (const [name, key] of Object.entries(names)) {
  if (name.startsWith('//')) continue;
  const value = lookup(key);
  if (typeof value !== 'string') {
    missing.push(`${name} → ${key}`);
    continue;
  }
  args.push('-e', `${name}=${escape(value)}`);
}
if (missing.length > 0) {
  process.stderr.write(`Missing ${lang} strings (the app renamed or removed them):\n  ${missing.join('\n  ')}\n`);
  process.exit(1);
}
process.stdout.write(args.join('\0'));
