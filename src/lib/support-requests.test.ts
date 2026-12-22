import {
  CONCERN_REASONS,
  SUPPORT_EMAIL,
  isConcernReady,
  isSupportRequestReady,
  submitGeneralConcern,
  submitSupportRequest,
  supportMailUrl,
  withoutLoneSurrogates,
} from './support-requests';

function decodedQuery(url: string): string[] {
  return url
    .split('?')[1]!
    .split('&')
    .map((pair) => decodeURIComponent(pair.split('=')[1]!));
}

describe('supportMailUrl', () => {
  it('addresses support and encodes the subject and body', () => {
    const url = supportMailUrl('Can’t sign in & stuck', 'Line one\nLine two?');
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    // Nothing unencoded that would end the query early.
    expect(url.split('?')[1]?.split('&')).toHaveLength(2);
    expect(decodedQuery(url)).toEqual(['Can’t sign in & stuck', 'Line one\nLine two?']);
  });

  it('trims and keeps Arabic text intact', () => {
    expect(supportMailUrl('  Hi  ', ' there ')).toBe(`mailto:${SUPPORT_EMAIL}?subject=Hi&body=there`);
    expect(decodedQuery(supportMailUrl('مشكلة', 'محتاج مساعدة'))).toEqual(['مشكلة', 'محتاج مساعدة']);
  });

  it('never throws on a half emoji', () => {
    expect(supportMailUrl('Cut \uD83C', '\uDC00')).toBe(`mailto:${SUPPORT_EMAIL}?subject=Cut&body=`);
  });
});

describe('withoutLoneSurrogates', () => {
  it('drops a half emoji and keeps whole ones', () => {
    expect(withoutLoneSurrogates('ok \uD83C')).toBe('ok ');
    expect(withoutLoneSurrogates('\uDE00 ok')).toBe(' ok');
    expect(withoutLoneSurrogates('hi 🎬 مرحبا')).toBe('hi 🎬 مرحبا');
  });
});

describe('readiness', () => {
  it('a support request needs a subject and a message', () => {
    expect(isSupportRequestReady({ subject: 'Subject', message: 'Message' })).toBe(true);
    expect(isSupportRequestReady({ subject: '', message: 'Message' })).toBe(false);
    expect(isSupportRequestReady({ subject: 'Subject', message: '   ' })).toBe(false);
  });

  it('a concern needs a reason, a description and the good-faith tick', () => {
    const ready = { reason: 'harassment', details: 'What happened', goodFaith: true } as const;
    expect(isConcernReady(ready)).toBe(true);
    expect(isConcernReady({ ...ready, goodFaith: false })).toBe(false);
    expect(isConcernReady({ ...ready, reason: null })).toBe(false);
    expect(isConcernReady({ ...ready, details: ' ' })).toBe(false);
  });

  it('offers each kind of concern once, ending with Other', () => {
    expect(new Set(CONCERN_REASONS).size).toBe(CONCERN_REASONS.length);
    expect(CONCERN_REASONS[CONCERN_REASONS.length - 1]).toBe('other');
  });
});

describe('submitting', () => {
  it('hands a support request over with its subject and message, never claiming it was sent', async () => {
    const openMailApp = jest.fn().mockResolvedValue(true);
    await expect(submitSupportRequest({ subject: 'Help', message: 'Details' }, { openMailApp })).resolves.toBe(
      'handedOff',
    );
    expect(decodedQuery(openMailApp.mock.calls[0][0])).toEqual(['Help', 'Details']);
  });

  it('names the kind of concern in the subject', async () => {
    const openMailApp = jest.fn().mockResolvedValue(true);
    const outcome = await submitGeneralConcern(
      { reason: 'harassment', details: 'What happened', reasonLabel: 'Harassment', subjectPrefix: 'Report a concern' },
      { openMailApp },
    );
    expect(outcome).toBe('handedOff');
    expect(decodedQuery(openMailApp.mock.calls[0][0])).toEqual(['Report a concern: Harassment', 'What happened']);
  });

  it('fails when no email app takes it', async () => {
    const openMailApp = jest.fn().mockResolvedValue(false);
    await expect(submitSupportRequest({ subject: 'a', message: 'b' }, { openMailApp })).resolves.toBe('failed');
  });
});
