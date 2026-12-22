import { TalentCategoryField } from '../dto/category';
import { RegisterMediaInput } from '../dto/media';
import { MISSING_ITEM_KEYS } from '../constants/completeness';
import {
  ANY_MODELING_CATEGORY,
  coerceTalentCategory,
  LegacyTalentCategoryValues,
  MediaKindValues,
  MODELING_TALENT_CATEGORIES,
  normalizeTalentCategories,
  PICKABLE_TALENT_CATEGORIES,
  TalentCategoryValues,
} from '../enums';
import { CATEGORY_META, categoryLabel } from './categories';
import { isSkillGroupIcon } from './skill-taxonomy';

// Round 4 set 3 (B1, SET3-CONTRACT §1.1): nine types plus the transitional
// MODEL. VOICE_OVER is a category again and is kept as sent; AUDIO is
// back only as the one voice sample (UX phase B3b).

describe('talent types → 9', () => {
  it('emits the nine types plus MODEL, each with display metadata', () => {
    expect(TalentCategoryValues).toEqual([
      'ACTOR',
      'COMMERCIAL_TALENT',
      'FASHION_MODEL',
      'BEAUTY_MODEL',
      'FITNESS_MODEL',
      'PARTS_MODEL',
      'CONTENT_CREATOR',
      'VOICE_OVER',
      'EXTRA',
      'MODEL',
    ]);
    expect(CATEGORY_META.map((meta) => meta.value)).toEqual([...TalentCategoryValues]);
  });

  it('offers the nine in picker order, never MODEL', () => {
    expect(PICKABLE_TALENT_CATEGORIES).toEqual(
      TalentCategoryValues.filter((value) => value !== ANY_MODELING_CATEGORY),
    );
    expect(MODELING_TALENT_CATEGORIES).toEqual([
      'FASHION_MODEL',
      'BEAUTY_MODEL',
      'FITNESS_MODEL',
      'PARTS_MODEL',
    ]);
  });

  it('gives every tile exactly one piece of art from the existing sets', () => {
    for (const meta of CATEGORY_META) {
      expect(Boolean(meta.iconPath) !== Boolean(meta.symbol)).toBe(true);
      if (meta.symbol) expect(isSkillGroupIcon(meta.symbol)).toBe(true);
    }
  });

  it('keeps VOICE_OVER and MODEL as sent, and still maps the four legacy values', () => {
    expect(LegacyTalentCategoryValues).not.toContain('VOICE_OVER');
    expect(coerceTalentCategory('VOICE_OVER')).toBe('VOICE_OVER');
    expect(TalentCategoryField.parse('VOICE_OVER')).toBe('VOICE_OVER');
    expect(TalentCategoryField.parse('MODEL')).toBe('MODEL');
    expect(TalentCategoryField.parse('PARTS_MODEL')).toBe('PARTS_MODEL');
    expect(normalizeTalentCategories(['MODEL', 'VOICE_OVER', 'DANCER', 'SINGER'])).toEqual([
      'MODEL',
      'VOICE_OVER',
      'COMMERCIAL_TALENT',
    ]);
  });

  it('labels MODEL as the design\'s Model, and an unknown value by its wire value', () => {
    expect(categoryLabel('MODEL', 'en')).toBe('Model');
    expect(categoryLabel('MODEL', 'ar')).toBe('عارض أزياء');
    expect(categoryLabel('VOICE_OVER', 'en')).toBe('Voice Talent');
    expect(categoryLabel('STUNT_DOUBLE', 'en')).toBe('STUNT_DOUBLE');
  });

  it('takes AUDIO back only as the voice sample (B3b), never in completeness', () => {
    expect(MediaKindValues).toEqual(['IMAGE', 'VIDEO', 'AUDIO']);
    const voice = { key: 'talent/t1/audio/x.m4a', kind: 'AUDIO', durationMs: 24_000 };
    expect(RegisterMediaInput.safeParse(voice).success).toBe(true);
    expect(RegisterMediaInput.safeParse({ ...voice, durationMs: 61_000 }).success).toBe(false);
    expect(RegisterMediaInput.safeParse({ ...voice, isPrimary: true }).success).toBe(false);
    expect(RegisterMediaInput.safeParse({ ...voice, isIntro: true }).success).toBe(false);
    expect(RegisterMediaInput.safeParse({ ...voice, thumbKey: 'talent/t1/thumb/x.jpg' }).success).toBe(false);
    expect(MISSING_ITEM_KEYS).not.toContain('voice_sample');
  });
});
