import { TALENT_BIO_MAX, TALENT_CATEGORIES_MAX, TALENT_CATEGORIES_MIN } from './talent';
import { CreateTalentProfileInput, UpdateTalentProfileInput } from '../dto/talent';
import { TalentCategoryInputValues, TalentCategoryValues } from '../enums';

// The constant exists so screens stop inventing their own cap (T-10). It is
// only worth anything if it still matches what the API will accept, so these
// assert against the DTO rather than restating the number.

const base = {
  displayName: 'Salma',
  dob: '1995-04-02T00:00:00.000Z',
  gender: 'FEMALE',
  governorate: 'Cairo',
  city: 'Nasr City',
};

function withCategories(count: number) {
  return CreateTalentProfileInput.safeParse({
    ...base,
    // The RAW input list (legacy values included) — the canonical one is
    // only TALENT_CATEGORIES_MAX long, so it cannot express "one past the
    // raw cap", which is the case that matters here.
    categories: TalentCategoryInputValues.slice(0, count),
  });
}

describe('TALENT_CATEGORIES_MAX', () => {
  it('is every canonical category, and the DTO accepts them all', () => {
    expect(TALENT_CATEGORIES_MAX).toBe(TalentCategoryValues.length);
    const parsed = CreateTalentProfileInput.safeParse({
      ...base,
      categories: [...TalentCategoryValues],
    });
    expect(parsed.success).toBe(true);
  });

  it('raises the raw cap to twelve (round 4 set 3) and keeps VOICE_OVER as sent', () => {
    const parsed = CreateTalentProfileInput.safeParse({
      ...base,
      categories: ['ACTOR', 'MODEL', 'EXTRA', 'CONTENT_CREATOR', 'VOICE_OVER', 'COMMERCIAL_TALENT'],
    });
    expect(parsed.success && parsed.data.categories).toEqual([
      'ACTOR',
      'MODEL',
      'EXTRA',
      'CONTENT_CREATOR',
      'VOICE_OVER',
      'COMMERCIAL_TALENT',
    ]);
    // Twelve raw values (legacy ones included) still save; thirteen do not.
    expect(withCategories(12).success).toBe(true);
    expect(withCategories(13).success).toBe(false);
  });

  it('matches the DTO floor too — a profile with none cannot be searched for', () => {
    expect(withCategories(TALENT_CATEGORIES_MIN).success).toBe(true);
    expect(withCategories(0).success).toBe(false);
  });
});

describe('TALENT_BIO_MAX', () => {
  it('is exactly the bio length the DTO accepts (T-12)', () => {
    expect(UpdateTalentProfileInput.safeParse({ bio: 'x'.repeat(TALENT_BIO_MAX) }).success).toBe(
      true,
    );
  });

  it('is the point past which the DTO refuses', () => {
    expect(
      UpdateTalentProfileInput.safeParse({ bio: 'x'.repeat(TALENT_BIO_MAX + 1) }).success,
    ).toBe(false);
  });
});
