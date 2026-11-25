import { TalentCategoryField } from '../dto/category';
import { RegisterMediaInput } from '../dto/media';
import { MISSING_ITEM_KEYS } from '../constants/completeness';
import {
  coerceTalentCategory,
  MediaKindValues,
  normalizeTalentCategories,
  TalentCategoryValues,
} from '../enums';
import { CATEGORY_META } from './categories';

// Production round 3 mirrors the backend: voice-over is gone. VOICE_OVER is a
// legacy value coerced to ACTOR, AUDIO voice samples cannot be uploaded, and
// completeness no longer asks for one.

describe('voice-over retirement', () => {
  it('offers the five canonical categories, each with display metadata', () => {
    expect(TalentCategoryValues).not.toContain('VOICE_OVER');
    expect(CATEGORY_META.map((meta) => meta.value).sort()).toEqual(
      [...TalentCategoryValues].sort(),
    );
  });

  it('coerces VOICE_OVER to ACTOR at input boundaries', () => {
    expect(coerceTalentCategory('VOICE_OVER')).toBe('ACTOR');
    expect(TalentCategoryField.parse('VOICE_OVER')).toBe('ACTOR');
    expect(normalizeTalentCategories(['MODEL', 'VOICE_OVER', 'ACTOR'])).toEqual([
      'MODEL',
      'ACTOR',
    ]);
  });

  it('no longer uploads AUDIO or asks for a voice sample', () => {
    expect(MediaKindValues).toEqual(['IMAGE', 'VIDEO']);
    expect(
      RegisterMediaInput.safeParse({ key: 'talent/t1/audio/x.m4a', kind: 'AUDIO' }).success,
    ).toBe(false);
    expect(MISSING_ITEM_KEYS).not.toContain('voice_sample');
  });
});
