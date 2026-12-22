import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import { consentSentence, consentSentenceParts } from './consent-sentence';

function copyFrom(locale: typeof en) {
  return {
    lead: locale.auth.signUp.terms.lead,
    terms: locale.auth.legal.terms,
    joiner: locale.auth.signUp.terms.joiner,
    privacy: locale.auth.legal.privacy,
    tail: locale.auth.legal.end,
  };
}

describe('the Terms tick sentence', () => {
  it('reads as one English sentence with its spaces', () => {
    expect(consentSentence(copyFrom(en))).toBe('I agree to the Terms and Privacy Policy.');
  });

  it('reads as one Arabic sentence, "و" joined to the next word', () => {
    expect(consentSentence(copyFrom(ar as typeof en))).toBe('موافق على الشروط وسياسة الخصوصية.');
  });

  it('puts the spaces back whatever the pieces carry', () => {
    const parts = consentSentenceParts({ lead: ' I agree to the ', terms: 'Terms', joiner: ' and ', privacy: 'Privacy', tail: ' . ' });
    expect(parts).toEqual({ lead: 'I agree to the ', joiner: ' and ', tail: '.' });
  });
});
