import ar from './locales/ar.json';
import en from './locales/en.json';

// =============================================================================
// Production round 3 — guards for the Egyptian Arabic rewrite
// (docs/i18n/ar-eg-style.md).
// -----------------------------------------------------------------------------
// One digit system: the app formats every Arabic date and amount with Latin
// digits (AR_INTL_LOCALE, src/lib/intl-locale.ts), so copy must not hard-code
// Arabic-Indic digits (٠–٩) or a screen shows two numbering systems.
// Placeholders must survive translation exactly, or interpolation renders the
// raw `{{name}}` text (or nothing).
// =============================================================================

type Tree = { readonly [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [[path, value] as [string, string]] : leaves(value, path);
  });
}

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const ARABIC_INDIC_DIGIT = /[٠-٩]/;
const PLACEHOLDER = /\{\{\s*[^}]+?\s*\}\}/g;

const arLeaves = leaves(ar as Tree);
const enByKey = new Map(leaves(en as Tree));

function placeholders(text: string): string[] {
  return (text.match(PLACEHOLDER) ?? []).map((p) => p.replace(/\s+/g, '')).sort();
}

describe('Arabic copy policy', () => {
  it('never hard-codes Arabic-Indic digits', () => {
    const offenders = arLeaves.filter(([, text]) => ARABIC_INDIC_DIGIT.test(text)).map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it('keeps every English placeholder in non-plural keys', () => {
    const mismatches = arLeaves
      .filter(([key]) => !PLURAL_SUFFIX.test(key) && enByKey.has(key))
      .filter(([key, text]) => placeholders(text).join('|') !== placeholders(enByKey.get(key)!).join('|'))
      .map(([key]) => key);
    expect(mismatches).toEqual([]);
  });

  it('keeps every non-count placeholder in each Arabic plural form', () => {
    const mismatches = arLeaves
      .filter(([key]) => PLURAL_SUFFIX.test(key))
      .filter(([key, text]) => {
        const stem = key.replace(PLURAL_SUFFIX, '');
        const source = enByKey.get(`${stem}_other`) ?? enByKey.get(`${stem}_one`);
        if (source === undefined) return false;
        const needed = placeholders(source).filter((p) => p !== '{{count}}');
        const have = placeholders(text);
        return needed.some((p) => !have.includes(p));
      })
      .map(([key]) => key);
    expect(mismatches).toEqual([]);
  });
});
