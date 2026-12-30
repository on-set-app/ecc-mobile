import { createInstance } from 'i18next';

import ar from './locales/ar.json';
import en from './locales/en.json';

import { funnelTotal, roleApplicantsLabel } from '../screens/projects/funnel';

const zero = { submitted: 0, shortlisted: 0, booked: 0 };

async function tFor(lng: 'en' | 'ar') {
  const i18n = createInstance();
  await i18n.init({ lng, resources: { en: { translation: en }, ar: { translation: ar } }, interpolation: { escapeValue: false } });
  return i18n.t.bind(i18n);
}

describe('funnelTotal', () => {
  it('adds the three live folders and leaves out No', () => {
    expect(funnelTotal({ submitted: 3, shortlisted: 2, booked: 1, rejected: 9 } as never)).toBe(6);
    expect(funnelTotal(zero)).toBe(0);
  });
});

describe('roleApplicantsLabel', () => {
  it('is null while the counts are not in', async () => {
    expect(roleApplicantsLabel(await tFor('en'), undefined)).toBeNull();
  });

  it('counts applicants in English', async () => {
    const t = await tFor('en');
    expect(roleApplicantsLabel(t, zero)).toBe('No applicants');
    expect(roleApplicantsLabel(t, { ...zero, submitted: 1 })).toBe('1 applicant');
    expect(roleApplicantsLabel(t, { submitted: 3, shortlisted: 2, booked: 1 })).toBe('6 applicants');
  });

  it('counts applicants in Arabic with 0-9 digits', async () => {
    const t = await tFor('ar');
    for (const n of [0, 1, 2, 3, 11, 100]) {
      const label = roleApplicantsLabel(t, { ...zero, submitted: n }) ?? '';
      expect(label).not.toBe('');
      expect(label).not.toMatch(/[٠-٩]/);
      if (n > 2) expect(label).toContain(String(n));
    }
  });
});
