import { TalentSearchRow } from './talent';

// GET /v1/talents rows gain `reel` (round 4 E2). Older servers don't send
// the key, so every shape below must parse.

const BASE = {
  id: 't1',
  displayName: 'Nour Hassan',
  primaryPhotoUrl: null,
  categories: ['ACTOR'],
  ageBucket: '25-34',
  governorate: 'Cairo',
  city: null,
  heightCm: null,
  lastActiveBucket: 'today',
  verified: false,
  ratingAvg: null,
  ratingCount: 0,
};

describe('TalentSearchRow.reel', () => {
  it('parses a row from a server that does not send the key', () => {
    const row = TalentSearchRow.parse(BASE);
    expect(row.reel).toBeUndefined();
  });

  it('parses no reel', () => {
    expect(TalentSearchRow.parse({ ...BASE, reel: null }).reel).toBeNull();
  });

  it('parses a reel with its length in seconds', () => {
    expect(TalentSearchRow.parse({ ...BASE, reel: { durationSec: 48 } }).reel).toEqual({
      durationSec: 48,
    });
  });

  it('parses a reel whose length is unknown', () => {
    expect(TalentSearchRow.parse({ ...BASE, reel: { durationSec: null } }).reel).toEqual({
      durationSec: null,
    });
  });

  it('refuses a reel that is not an object', () => {
    expect(TalentSearchRow.safeParse({ ...BASE, reel: 48 }).success).toBe(false);
  });
});
