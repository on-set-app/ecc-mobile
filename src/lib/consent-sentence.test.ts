import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import { consentPlainSentence, consentSentenceRuns } from './consent-sentence';

describe('the consent tick sentence', () => {
  it('reads as one English sentence, 18 or older and both documents', () => {
    expect(consentPlainSentence(en.auth.signUp.consent)).toBe(
      "I'm 18 or older and I agree to the Terms and the Privacy Policy.",
    );
  });

  it('reads as one Arabic sentence with Latin digits, "و" joined to the next word', () => {
    expect(consentPlainSentence(ar.auth.signUp.consent)).toBe(
      'عندي 18 سنة أو أكتر وموافق على الشروط وسياسة الخصوصية.',
    );
  });

  it.each([
    ['en', en.auth.signUp.consent],
    ['ar', ar.auth.signUp.consent],
  ])('links Terms and then the Privacy Policy (%s)', (_lang, sentence) => {
    const links = consentSentenceRuns(sentence).filter((run) => run.kind !== 'text');
    expect(links.map((run) => run.kind)).toEqual(['terms', 'privacy']);
  });

  it('splits text and links in reading order', () => {
    expect(consentSentenceRuns('A <terms>T</terms> and <privacy>P</privacy>.')).toEqual([
      { kind: 'text', text: 'A ' },
      { kind: 'terms', text: 'T' },
      { kind: 'text', text: ' and ' },
      { kind: 'privacy', text: 'P' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('keeps a slip in the marks as text instead of losing words', () => {
    expect(consentPlainSentence('A <terms>T</privacy> B')).toBe('A <terms>T</privacy> B');
    expect(consentSentenceRuns('No links')).toEqual([{ kind: 'text', text: 'No links' }]);
  });
});
