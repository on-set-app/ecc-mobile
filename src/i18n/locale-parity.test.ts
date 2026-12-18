import nativeAr from '../../assets/locales/ar.json';
import nativeEn from '../../assets/locales/en.json';
import ar from './locales/ar.json';
import en from './locales/en.json';

// Every English key must exist in Arabic. Arabic has more plural forms than
// English (i18next uses zero, one, two, few, many and other for ar), so an
// extra Arabic key is fine only when it is a plural form of an English
// plural key. Nothing else may exist in one locale and not the other.

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

type Tree = { [key: string]: string | Tree };

function leafKeys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [path] : leafKeys(value, path);
  });
}

function pluralBase(key: string): string | null {
  return PLURAL_SUFFIX.test(key) ? key.replace(PLURAL_SUFFIX, '') : null;
}

describe.each([
  ['src/i18n/locales', en as Tree, ar as Tree],
  ['assets/locales', nativeEn as Tree, nativeAr as Tree],
])('%s key parity', (_dir, enTree, arTree) => {
  const enKeys = leafKeys(enTree);
  const arKeys = leafKeys(arTree);
  const enSet = new Set(enKeys);
  const arSet = new Set(arKeys);
  const enPluralBases = new Set(enKeys.map(pluralBase).filter((base): base is string => base !== null));

  it('has every English key in Arabic', () => {
    expect(enKeys.filter((key) => !arSet.has(key))).toEqual([]);
  });

  it('has no Arabic key without an English one, beyond extra plural forms', () => {
    const extra = arKeys.filter((key) => !enSet.has(key));
    expect(extra.filter((key) => !enPluralBases.has(pluralBase(key) ?? ''))).toEqual([]);
  });
});
