import { TALENT_CATEGORIES_MAX } from '../shared/constants/talent';
import { PICKABLE_TALENT_CATEGORIES } from '../shared/enums';
import {
  addVoiceActing,
  answerModelingKind,
  categoriesToValidate,
  categoryPickCap,
  isKnownTalentCategory,
  offeredCategories,
  PRE_SET3_TALENT_CATEGORIES,
  SETUP_TALENT_CATEGORIES,
  talentTypesServerOf,
  visibleTalentPrompts,
} from './talent-types';

describe('talentTypesServerOf (§1.4)', () => {
  it('reads a pendingPrompts list, even an empty one, as a set-3 server', () => {
    expect(talentTypesServerOf({ pendingPrompts: [] })).toBe('set3');
    expect(talentTypesServerOf({ pendingPrompts: ['MODELING_KIND'] })).toBe('set3');
  });

  it('reads a missing key as a pre-set-3 server', () => {
    expect(talentTypesServerOf({})).toBe('pre-set3');
    expect(talentTypesServerOf({ pendingPrompts: undefined })).toBe('pre-set3');
  });
});

describe('offeredCategories', () => {
  it('offers the nine on a set-3 server and before the server is known', () => {
    expect(offeredCategories('set3')).toEqual([...PICKABLE_TALENT_CATEGORIES]);
    expect(offeredCategories('unknown')).toEqual([...PICKABLE_TALENT_CATEGORIES]);
    expect(offeredCategories('set3')).not.toContain('MODEL');
  });

  it('offers the old five on a pre-set-3 server', () => {
    expect(offeredCategories('pre-set3')).toEqual([...PRE_SET3_TALENT_CATEGORIES]);
    expect(PRE_SET3_TALENT_CATEGORIES).toHaveLength(5);
    expect(PRE_SET3_TALENT_CATEGORIES).toContain('MODEL');
  });

  it('keeps a held MODEL or unknown value visible after the offer, once', () => {
    expect(offeredCategories('set3', ['ACTOR', 'MODEL', 'MODEL'])).toEqual([
      ...PICKABLE_TALENT_CATEGORIES,
      'MODEL',
    ]);
    expect(offeredCategories('set3', ['STUNT_DOUBLE'])).toEqual([
      ...PICKABLE_TALENT_CATEGORIES,
      'STUNT_DOUBLE',
    ]);
    expect(offeredCategories('pre-set3', ['MODEL'])).toEqual([...PRE_SET3_TALENT_CATEGORIES]);
  });
});

describe('categoryPickCap', () => {
  it('never states more than the picker offers', () => {
    expect(categoryPickCap(offeredCategories('set3'))).toBe(9);
    expect(categoryPickCap(offeredCategories('set3', ['MODEL']))).toBe(10);
    expect(categoryPickCap(offeredCategories('pre-set3'))).toBe(5);
    expect(TALENT_CATEGORIES_MAX).toBe(10);
  });
});

describe('isKnownTalentCategory', () => {
  it('knows the ten emitted values only', () => {
    expect(isKnownTalentCategory('PARTS_MODEL')).toBe(true);
    expect(isKnownTalentCategory('MODEL')).toBe(true);
    expect(isKnownTalentCategory('DANCER')).toBe(false);
  });
});

describe('categoriesToValidate', () => {
  it('keeps the known values for the schema and leaves an unknown one out', () => {
    expect(categoriesToValidate(['ACTOR', 'STUNT_DOUBLE', 'MODEL'])).toEqual(['ACTOR', 'MODEL']);
  });

  it('is undefined when only unknown values are held', () => {
    expect(categoriesToValidate(['STUNT_DOUBLE'])).toBeUndefined();
    expect(categoriesToValidate([])).toBeUndefined();
  });
});

describe('visibleTalentPrompts (§1.3)', () => {
  it('shows nothing on a pre-set-3 server', () => {
    expect(visibleTalentPrompts({ categories: ['MODEL'] })).toEqual([]);
  });

  it('shows the pending prompts in a fixed order and skips unknown names', () => {
    expect(
      visibleTalentPrompts({
        pendingPrompts: ['VOICE_ACTING_BACK', 'SOMETHING_NEW', 'MODELING_KIND'],
        categories: ['ACTOR', 'MODEL'],
      }),
    ).toEqual(['MODELING_KIND', 'VOICE_ACTING_BACK']);
  });

  it('drops a prompt whose answer is already in the categories', () => {
    expect(
      visibleTalentPrompts({
        pendingPrompts: ['MODELING_KIND', 'VOICE_ACTING_BACK'],
        categories: ['FASHION_MODEL', 'VOICE_OVER'],
      }),
    ).toEqual([]);
  });
});

describe('answerModelingKind', () => {
  it('replaces MODEL in place with the chosen types, in picker order', () => {
    expect(
      answerModelingKind(['ACTOR', 'MODEL', 'EXTRA'], ['PARTS_MODEL', 'FASHION_MODEL']),
    ).toEqual(['ACTOR', 'FASHION_MODEL', 'PARTS_MODEL', 'EXTRA']);
  });

  it('does not repeat a type already held', () => {
    expect(answerModelingKind(['BEAUTY_MODEL', 'MODEL'], ['BEAUTY_MODEL'])).toEqual([
      'BEAUTY_MODEL',
    ]);
  });

  it('still adds the picks when MODEL is already gone', () => {
    expect(answerModelingKind(['ACTOR'], ['FITNESS_MODEL'])).toEqual(['ACTOR', 'FITNESS_MODEL']);
  });

  it('refuses an empty answer', () => {
    expect(answerModelingKind(['MODEL'], [])).toBeNull();
  });
});

describe('addVoiceActing', () => {
  it('adds VOICE_OVER once', () => {
    expect(addVoiceActing(['ACTOR'])).toEqual(['ACTOR', 'VOICE_OVER']);
    expect(addVoiceActing(['VOICE_OVER'])).toEqual(['VOICE_OVER']);
  });
});

describe('SETUP_TALENT_CATEGORIES (the setup\'s "What do you do?" list)', () => {
  it('is today\'s pickable list until the taxonomy moves to the five', () => {
    expect(SETUP_TALENT_CATEGORIES).toEqual(PICKABLE_TALENT_CATEGORIES);
  });

  it('never offers the transitional MODEL or a legacy value', () => {
    for (const value of ['MODEL', 'DANCER', 'SINGER', 'PRESENTER', 'PROMOTER']) {
      expect(SETUP_TALENT_CATEGORIES).not.toContain(value);
    }
  });
});
