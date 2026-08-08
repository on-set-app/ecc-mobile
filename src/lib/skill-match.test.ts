import { skillMatchTags } from './skill-match';

describe('skillMatchTags', () => {
  it('returns nothing when the view carries no match (talent-side rows)', () => {
    expect(skillMatchTags(null)).toEqual([]);
  });

  it('shows no tag for a list the role never filled in', () => {
    // "0 of 0" would read as a failure the applicant caused.
    expect(
      skillMatchTags({
        requiredHits: 0,
        requiredTotal: 0,
        preferredHits: 0,
        preferredTotal: 0,
      }),
    ).toEqual([]);
  });

  it('shows a zero-hit tag when the role DID ask — the order has to be explainable', () => {
    expect(
      skillMatchTags({
        requiredHits: 0,
        requiredTotal: 3,
        preferredHits: 0,
        preferredTotal: 0,
      }),
    ).toEqual([{ kind: 'required', hits: 0, total: 3, complete: false }]);
  });

  it('marks a full house complete, per list', () => {
    expect(
      skillMatchTags({
        requiredHits: 3,
        requiredTotal: 3,
        preferredHits: 1,
        preferredTotal: 2,
      }),
    ).toEqual([
      { kind: 'required', hits: 3, total: 3, complete: true },
      { kind: 'preferred', hits: 1, total: 2, complete: false },
    ]);
  });

  it('keeps required before preferred, matching the rank order', () => {
    const tags = skillMatchTags({
      requiredHits: 1,
      requiredTotal: 2,
      preferredHits: 2,
      preferredTotal: 2,
    });
    expect(tags.map((tag) => tag.kind)).toEqual(['required', 'preferred']);
  });
});
