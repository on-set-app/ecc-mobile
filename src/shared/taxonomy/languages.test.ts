import { languageLabel } from './languages';

describe('languageLabel', () => {
  it('localizes a known language for Arabic readers', () => {
    expect(languageLabel('Arabic', 'ar')).toBe('العربية');
    expect(languageLabel('French', 'en')).toBe('French');
  });

  it('shows an unknown stored value as written', () => {
    expect(languageLabel('Nubian', 'ar')).toBe('Nubian');
  });

  it('reads ISO codes and odd casing that older rows carry (QA: "ar · en")', () => {
    expect(languageLabel('ar', 'ar')).toBe('العربية');
    expect(languageLabel('en', 'en')).toBe('English');
    expect(languageLabel('ENGLISH', 'ar')).toBe('الإنجليزية');
  });
});
