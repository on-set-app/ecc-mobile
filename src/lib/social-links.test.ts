import { normalizeSocialInput, socialUrlToHandle } from './social-links';

describe('normalizeSocialInput', () => {
  test('turns @handle into the canonical platform URL', () => {
    expect(normalizeSocialInput('INSTAGRAM', '@sara.actor')).toBe(
      'https://instagram.com/sara.actor',
    );
    expect(normalizeSocialInput('TIKTOK', '@sara')).toBe('https://tiktok.com/@sara');
  });

  test('accepts a bare handle without @', () => {
    expect(normalizeSocialInput('X', 'sara_actor')).toBe('https://x.com/sara_actor');
  });

  test('accepts a pasted URL on the right host, upgrading scheme-less input', () => {
    expect(normalizeSocialInput('INSTAGRAM', 'instagram.com/sara')).toBe(
      'https://instagram.com/sara',
    );
    expect(normalizeSocialInput('YOUTUBE', 'https://youtu.be/abc123')).toBe(
      'https://youtu.be/abc123',
    );
  });

  test('rejects URLs on the wrong host for the platform', () => {
    expect(normalizeSocialInput('INSTAGRAM', 'https://tiktok.com/@sara')).toBeNull();
  });

  test('rejects non-https URLs', () => {
    expect(normalizeSocialInput('WEBSITE', 'http://sara.example')).toBeNull();
  });

  test('WEBSITE accepts any https host but no bare handles', () => {
    expect(normalizeSocialInput('WEBSITE', 'https://sara-portfolio.com')).toBe(
      'https://sara-portfolio.com/',
    );
    expect(normalizeSocialInput('WEBSITE', 'sara')).toBeNull();
  });

  test('IMDB requires a pasted imdb.com URL', () => {
    expect(normalizeSocialInput('IMDB', 'https://www.imdb.com/name/nm0000123/')).toBe(
      'https://www.imdb.com/name/nm0000123/',
    );
    expect(normalizeSocialInput('IMDB', '@sara')).toBeNull();
  });

  test('rejects empty and malformed input', () => {
    expect(normalizeSocialInput('INSTAGRAM', '   ')).toBeNull();
    expect(normalizeSocialInput('INSTAGRAM', 'has spaces in it')).toBeNull();
  });
});

describe('socialUrlToHandle', () => {
  test('recovers @handle from a canonical URL', () => {
    expect(
      socialUrlToHandle({ platform: 'INSTAGRAM', url: 'https://instagram.com/sara' }),
    ).toBe('@sara');
    expect(
      socialUrlToHandle({ platform: 'TIKTOK', url: 'https://tiktok.com/@sara' }),
    ).toBe('@sara');
  });

  test('falls back to host+path for non-canonical URLs', () => {
    expect(
      socialUrlToHandle({
        platform: 'IMDB',
        url: 'https://www.imdb.com/name/nm0000123',
      }),
    ).toBe('imdb.com/name/nm0000123');
  });
});
