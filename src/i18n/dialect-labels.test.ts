import ar from './locales/ar.json';
import en from './locales/en.json';
import { DIALECT_PICKER_ORDER, DialectValues } from '../shared/enums';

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
