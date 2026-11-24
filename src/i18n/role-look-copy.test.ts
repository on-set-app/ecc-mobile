import ar from './locales/ar.json';
import en from './locales/en.json';
import { LOOK_MEASURES } from '../lib/role-look';

// =============================================================================
// Production round 2 (decisions 13, 14) — the keys role-look.ts and the skill
// pickers build at runtime, in both languages. A missing one renders the raw
// key on the talent's role page or in the picker.
// =============================================================================

const LOCALES = [
  ['en', en],
  ['ar', ar],
] as const;

const RANGE_FORMS = ['range', 'min', 'max', 'exact'] as const;
const SKILL_PICKER_KEYS = [
  'searchPlaceholder',
  'searchClear',
  'noMatches',
  'unlistedTitle',
  'unlistedNote',
] as const;

describe.each(LOCALES)('%s', (_lang, locale) => {
  const l = locale as typeof en;

  it('words every look range form, keeping the placeholder', () => {
    for (const measure of Object.values(LOOK_MEASURES)) {
      for (const form of RANGE_FORMS) {
        const copy = (l.roles.look[measure] as Record<string, string>)[form];
        expect(copy).toMatch(form === 'range' ? /\{\{range\}\}/ : /\{\{value\}\}/);
      }
    }
  });

  it('has the bounds errors the builder builds from the measure', () => {
    const errors = l.projects.role.errors as Record<string, string>;
    for (const measure of Object.values(LOOK_MEASURES)) {
      expect(errors[`${measure}Bounds`]).toMatch(/\{\{range\}\}/);
    }
  });

  it('has the pre-apply warning for each look measure', () => {
    const fit = l.applications.fit as Record<string, string>;
    for (const measure of Object.values(LOOK_MEASURES)) {
      expect(fit[measure]).toMatch(/\{\{range\}\}/);
      expect(fit[measure]).toMatch(/\{\{value\}\}/);
    }
  });

  it('has every skill picker line', () => {
    for (const key of SKILL_PICKER_KEYS) {
      expect(l.skillPicker[key]?.trim()).toBeTruthy();
    }
  });
});
