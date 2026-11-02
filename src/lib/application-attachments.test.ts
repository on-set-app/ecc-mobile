import type { MediaAssetView } from '../shared/dto/media';

import { attachmentsOf, resolveAttachments } from './application-attachments';

function media(id: string, url = `https://cdn.test/${id}.jpg`): MediaAssetView {
  return {
    id,
    kind: 'IMAGE',
    url,
    thumbUrl: null,
    durationMs: null,
    sizeBytes: null,
    mimeType: 'image/jpeg',
    isPrimary: false,
    isShowreel: false,
    dialect: null,
    shotType: null,
    capturedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
  } as MediaAssetView;
}

describe('resolveAttachments', () => {
  it('keeps the order the talent selected, not the gallery order', () => {
    const result = resolveAttachments(['b', 'a'], null, [media('a'), media('b')]);
    expect(result.items.map((m) => m.id)).toEqual(['b', 'a']);
    expect(result.unresolvedCount).toBe(0);
  });

  it('prefers the signed attachment over the gallery copy', () => {
    const result = resolveAttachments(
      ['a'],
      [media('a', 'https://signed.test/a')],
      [media('a', 'https://public.test/a')],
    );
    expect(result.items[0]?.url).toBe('https://signed.test/a');
  });

  it('counts ids nobody can resolve instead of dropping them', () => {
    const result = resolveAttachments(['a', 'gone', 'audio'], null, [media('a')]);
    expect(result.items).toHaveLength(1);
    expect(result.unresolvedCount).toBe(2);
  });

  it('ignores duplicate ids', () => {
    const result = resolveAttachments(['a', 'a'], null, [media('a')]);
    expect(result.items).toHaveLength(1);
  });

  it('handles no sources at all', () => {
    expect(resolveAttachments(['a'], undefined, undefined)).toEqual({
      items: [],
      unresolvedCount: 1,
    });
  });
});

describe('attachmentsOf', () => {
  it('returns null when the payload has no selectedMedia, or it is null', () => {
    expect(attachmentsOf({ id: 'x' })).toBeNull();
    expect(attachmentsOf({ selectedMedia: null })).toBeNull();
    expect(attachmentsOf(null)).toBeNull();
  });

  it('keeps only well-formed entries', () => {
    expect(
      attachmentsOf({ selectedMedia: [media('a'), { id: 1 }, null, { id: 'b' }] })?.map(
        (m) => m.id,
      ),
    ).toEqual(['a']);
  });
});
