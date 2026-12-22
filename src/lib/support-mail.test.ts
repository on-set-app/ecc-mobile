import {
  CONCERN_REASONS,
  SUPPORT_EMAIL,
  concernMail,
  isSupportRequestReady,
  supportMailUrl,
  withoutLoneSurrogates,
} from './support-mail';

describe('supportMailUrl', () => {
  it('addresses support and encodes the subject and body', () => {
    const url = supportMailUrl({ subject: 'Can’t sign in & stuck', body: 'Line one\nLine two?' });
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    expect(url).toContain(`subject=${encodeURIComponent('Can’t sign in & stuck')}`);
    expect(url).toContain(`body=${encodeURIComponent('Line one\nLine two?')}`);
    // Nothing unencoded that would end the query early.
    expect(url.split('?')[1]?.split('&')).toHaveLength(2);
  });

  it('trims what the person typed', () => {
    expect(supportMailUrl({ subject: '  Hi  ', body: ' there ' })).toBe(
      `mailto:${SUPPORT_EMAIL}?subject=Hi&body=there`,
    );
  });

  it('keeps Arabic text intact through the encoding', () => {
    const url = supportMailUrl({ subject: 'مشكلة', body: 'محتاج مساعدة' });
    const params = url.split('?')[1]!.split('&').map((p) => decodeURIComponent(p.split('=')[1]!));
    expect(params).toEqual(['مشكلة', 'محتاج مساعدة']);
  });
});

describe('lone surrogates', () => {
  it('drops a half emoji and keeps whole ones', () => {
    expect(withoutLoneSurrogates('ok \uD83C')).toBe('ok ');
    expect(withoutLoneSurrogates('\uDE00 ok')).toBe(' ok');
    expect(withoutLoneSurrogates('hi 🎬 مرحبا')).toBe('hi 🎬 مرحبا');
  });

  it('never makes the mail URL throw', () => {
    expect(() => supportMailUrl({ subject: 'Cut \uD83C', body: '\uDC00' })).not.toThrow();
    expect(supportMailUrl({ subject: 'Cut \uD83C', body: '\uDC00' })).toBe(
      `mailto:${SUPPORT_EMAIL}?subject=Cut&body=`,
    );
  });
});

describe('isSupportRequestReady', () => {
  it('needs both a subject and a message', () => {
    expect(isSupportRequestReady('Subject', 'Message')).toBe(true);
    expect(isSupportRequestReady('', 'Message')).toBe(false);
    expect(isSupportRequestReady('Subject', '   ')).toBe(false);
  });
});

describe('concernMail', () => {
  it('names the kind of concern in the subject and keeps the details as the body', () => {
    expect(
      concernMail({ subjectPrefix: 'Report a concern', reasonLabel: 'Harassment', details: 'What happened' }),
    ).toEqual({ subject: 'Report a concern: Harassment', body: 'What happened' });
  });

  it('offers each kind once, ending with Other', () => {
    expect(new Set(CONCERN_REASONS).size).toBe(CONCERN_REASONS.length);
    expect(CONCERN_REASONS[CONCERN_REASONS.length - 1]).toBe('other');
  });
});
