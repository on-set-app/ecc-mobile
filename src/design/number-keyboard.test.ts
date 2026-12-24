import { spokenName } from './field-affix';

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
  relative(from: string, to: string): string;
  sep: string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync, readdirSync } = require('fs');
const { join, relative, sep } = require('path');

// =============================================================================
// Numbers are entered as 0–9, and "+20" / the currency sit in a fixed box.
// -----------------------------------------------------------------------------
//   1. Every number field takes NUMBER_KEYBOARD (src/design/number-keyboard.ts):
//      no screen names number-pad, numeric, phone-pad or decimal-pad itself,
//      since on an Arabic iPhone those show Arabic-Indic digits.
//   2. The phone field and the role pay field put "+20" and the currency in
//      Input's prefix box (FieldAffix), never in the text, and the pay label
//      does not repeat the currency.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const SOURCE_DIRS = ['app', 'src'];

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(path);
    if (/\.test\.tsx?$/.test(entry.name)) return [];
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
  path: relative(ROOT, path).split(sep).join('/'),
  code: readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'),
}));

const code = (path: string) => files.find((f) => f.path === path)?.code ?? '';

describe('number keyboard', () => {
  it('is the 0–9 pad on iOS and the number pad on Android', () => {
    expect(code('src/design/number-keyboard.ts')).toContain(
      "Platform.OS === 'ios' ? 'ascii-capable-number-pad' : 'number-pad'",
    );
  });

  it('is the only keyboard any number field asks for', () => {
    const raw = files
      .filter((f) => f.path !== 'src/design/number-keyboard.ts')
      .filter((f) => /keyboardType=["'{]\s*['"]?(number-pad|numeric|phone-pad|decimal-pad|ascii-capable-number-pad)/.test(f.code))
      .map((f) => f.path);
    expect(raw).toEqual([]);
    expect(files.filter((f) => f.code.includes('keyboardType={NUMBER_KEYBOARD}')).length).toBeGreaterThanOrEqual(12);
  });
});

describe('prefix box', () => {
  it('draws the prefix in FieldAffix, inside the field, apart from the text', () => {
    const input = code('src/design/components/Input.tsx');
    expect(input).toContain('<FieldAffix');
    expect(input).not.toContain('prefixVariant');
    const affix = code('src/design/components/FieldAffix.tsx');
    expect(affix).toContain('pointerEvents="none"');
    expect(affix).toContain('importantForAccessibility="no-hide-descendants"');
  });

  it('puts "+20" in the box and keeps the phone field left to right', () => {
    const phone = code('src/components/PhoneField.tsx');
    expect(phone).toContain('prefix={PHONE_COUNTRY_CODE}');
    expect(phone).toMatch(/\bltr\b/);
    expect(phone).toContain('value={value}');
    expect(phone).not.toMatch(/PHONE_DISPLAY_PREFIX|value=\{[^}]*\+/);
  });

  it('puts the currency in the box on the role pay field', () => {
    expect(code('app/projects/[id]/role-builder.tsx')).toContain("prefix={t('common.currencyEgp')}");
  });

  it('reads the prefix after the field name', () => {
    expect(spokenName('Mobile number', '+20')).toBe('Mobile number, +20');
    expect(spokenName('Amount', 'EGP')).toBe('Amount, EGP');
    expect(spokenName('Mobile number', undefined)).toBe('Mobile number');
    expect(spokenName(undefined, '+20')).toBe('+20');
  });
});

describe('pay label', () => {
  it('does not repeat the currency the box shows', () => {
    const en = JSON.parse(readFileSync(join(ROOT, 'src/i18n/locales/en.json'), 'utf8'));
    const ar = JSON.parse(readFileSync(join(ROOT, 'src/i18n/locales/ar.json'), 'utf8'));
    expect(en.projects.role.payAmountLabel).toBe('Amount');
    expect(ar.projects.role.payAmountLabel).toBe('المبلغ');
    expect(en.common.currencyEgp).toBe('EGP');
    expect(ar.common.currencyEgp).toBe('ج.م');
  });
});
