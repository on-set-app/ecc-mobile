import ar from './locales/ar.json';
import en from './locales/en.json';
import { DIALECT_PICKER_ORDER, DialectGroupIds, DialectValues } from '../shared/enums';

// =============================================================================
// Production round 2 (decision 12) — fourteen dialects, labelled in both
// families the app reads (the talent wizard / profile and the role builder),
// in both languages. A missing key renders the raw enum on screen.
// =============================================================================

const FAMILIES = {
  'wizard.skills.dialects': (l: typeof en) => l.wizard.skills.dialects,
  'projects.role.dialectOptions': (l: typeof en) => l.projects.role.dialectOptions,
} as const;

describe.each(Object.entries(FAMILIES))('%s', (_family, pick) => {
  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)('labels every dialect in %s, and nothing else', (_lang, locale) => {
    const labels = pick(locale as typeof en) as Record<string, string>;
    expect(Object.keys(labels).sort()).toEqual([...DialectValues].sort());
    for (const value of DIALECT_PICKER_ORDER) {
      expect(labels[value]?.trim()).toBeTruthy();
    }
  });
});

describe('dialect group headers (decision 12)', () => {
  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)('names both picker groups in %s', (_lang, locale) => {
    const groups = (locale as typeof en).dialects.groups as Record<string, string>;
    for (const id of Object.values(DialectGroupIds)) {
      expect(groups[id]?.trim()).toBeTruthy();
    }
  });
});
