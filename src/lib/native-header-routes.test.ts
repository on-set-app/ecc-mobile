import { NATIVE_HEADER_ROUTES, showsNativeHeader } from './native-header-routes';

// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
interface DirentLike {
  name: string;
  isDirectory(): boolean;
}
interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { withFileTypes: true }): DirentLike[];
}
interface PathLike {
  join(...parts: string[]): string;
  dirname(path: string): string;
  relative(from: string, to: string): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync, readdirSync } = require('fs');
const { join, dirname, relative } = require('path');

const ROOT = join(__dirname, '..', '..');
const APP = join(ROOT, 'app');

/** A screen that sets the native bar: NativeHeader, or a page built on it. */
const DRAWS_NATIVE_HEADER = /<(NativeHeader|SettingsPage|ProjectPage|TalentProfileView)\b/;

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/src/screens/')) base = join(ROOT, spec.slice(2));
  else if (spec.startsWith('.') && from.includes(`${join('src', 'screens')}`)) base = join(dirname(from), spec);
  else return null;
  for (const candidate of [`${base}.tsx`, `${base}.ts`, join(base, 'index.ts')]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const memo = new Map<string, boolean>();
function drawsNativeHeader(file: string): boolean {
  const known = memo.get(file);
  if (known !== undefined) return known;
  memo.set(file, false);
  const source = readFileSync(file, 'utf8');
  let result = DRAWS_NATIVE_HEADER.test(source);
  if (!result) {
    const imports = /from '([^']+)'/g;
    for (let m = imports.exec(source); m && !result; m = imports.exec(source)) {
      const target = resolveImport(file, m[1]);
      if (target && drawsNativeHeader(target)) result = true;
    }
  }
  memo.set(file, result);
  return result;
}

/** Route files of the root stack: everything under app/ but the tabs and layouts. */
function rootStackRoutes(dir = APP): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '(tabs)') continue;
      names.push(...rootStackRoutes(path));
    } else if (entry.name.endsWith('.tsx') && entry.name !== '_layout.tsx' && !entry.name.startsWith('+native')) {
      names.push(relative(APP, path).replace(/\\/g, '/').replace(/\.tsx$/, ''));
    }
  }
  return names;
}

function modalRoutes(): string[] {
  const layout = readFileSync(join(APP, '_layout.tsx'), 'utf8');
  const names: string[] = [];
  const screen = /<Stack\.Screen\s+name="([^"]+)"([\s\S]*?)\/>/g;
  for (let m = screen.exec(layout); m; m = screen.exec(layout)) {
    if (/presentation:\s*'(modal|fullScreenModal|formSheet)'/.test(m[2])) names.push(m[1]);
  }
  return names;
}

describe('native header routes', () => {
  test.each([...NATIVE_HEADER_ROUTES])('%s is a route file', (name) => {
    expect(existsSync(join(APP, `${name}.tsx`))).toBe(true);
  });

  test('no modal route shows the native bar', () => {
    const modals = modalRoutes();
    expect(modals.length).toBeGreaterThan(0);
    for (const name of modals) expect(showsNativeHeader(name)).toBe(false);
  });

  test('every root-stack screen that sets the native bar is listed, and only those', () => {
    const drawing = rootStackRoutes()
      .filter((name) => drawsNativeHeader(join(APP, `${name}.tsx`)))
      .sort();
    expect(drawing).toEqual([...NATIVE_HEADER_ROUTES].sort());
  });

  test('unlisted routes keep the bar hidden', () => {
    expect(showsNativeHeader('setup-done')).toBe(false);
    expect(showsNativeHeader('welcome')).toBe(false);
    expect(showsNativeHeader('threads/[id]')).toBe(true);
    expect(showsNativeHeader('settings')).toBe(true);
  });
});
