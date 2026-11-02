import { languageLabel } from './languages';

describe('languageLabel', () => {
  it('localizes a known language for Arabic readers', () => {
    expect(languageLabel('Arabic', 'ar')).toBe('العربي');
    expect(languageLabel('French', 'en')).toBe('French');
  });

  it('shows an unknown stored value as written', () => {
    expect(languageLabel('Nubian', 'ar')).toBe('Nubian');
  });
});
