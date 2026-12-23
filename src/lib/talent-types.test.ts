import { TALENT_CATEGORIES_MAX } from '../shared/constants/talent';
import {
  LegacyTalentCategoryValues,
  MODELING_TALENT_CATEGORIES,
  PICKABLE_TALENT_CATEGORIES,
  TalentCategoryValues,
} from '../shared/enums';
import { categoryMatches } from '../shared/taxonomy/category-match';
import {
  addVoiceActing,
  answerModelingKind,
  categoriesToValidate,
  categoryPickCap,
  displayTalentCategories,
  displayTalentCategory,
  FIVE_TALENT_CATEGORIES,
  foldTalentCategory,
  isCategoryPicked,
  isKnownTalentCategory,
  modelingKindLabelKey,
  modelingKindsOffered,
  offeredCategories,
  pickOneCategory,
  PRE_SET3_TALENT_CATEGORIES,
  SETUP_TALENT_CATEGORIES,
  SHOW_FIVE_TALENT_CATEGORIES,
  TALENT_CATEGORY_CHOICES,
  talentCategoryChoicesFor,
  talentCategoryFilterValue,
  talentCategoryLabel,
  talentTypesServerOf,
  toggleCategoryFilter,
  toggleCategoryPick,
  toggleModelingKind,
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

describe('the design\'s 5: one switch', () => {
  it('is on by default, and every picker list is the 5 in the design\'s order', () => {
    expect(SHOW_FIVE_TALENT_CATEGORIES).toBe(true);
    expect(TALENT_CATEGORY_CHOICES).toEqual(['ACTOR', 'COMMERCIAL_TALENT', 'MODEL', 'CONTENT_CREATOR', 'VOICE_OVER']);
    expect(talentCategoryChoicesFor(true)).toEqual([...FIVE_TALENT_CATEGORIES]);
  });

  it('switched off, the pickers go back to the nine', () => {
    expect(talentCategoryChoicesFor(false)).toEqual([...PICKABLE_TALENT_CATEGORIES]);
  });
});

describe('the read-time fold', () => {
  // All 9 pickable values, MODEL, and the 4 legacy inputs.
  const five: Record<string, string> = {
    ACTOR: 'ACTOR',
    COMMERCIAL_TALENT: 'COMMERCIAL_TALENT',
    FASHION_MODEL: 'MODEL',
    BEAUTY_MODEL: 'MODEL',
    FITNESS_MODEL: 'MODEL',
    PARTS_MODEL: 'MODEL',
    CONTENT_CREATOR: 'CONTENT_CREATOR',
    VOICE_OVER: 'VOICE_OVER',
    EXTRA: 'ACTOR',
    MODEL: 'MODEL',
    DANCER: 'COMMERCIAL_TALENT',
    SINGER: 'COMMERCIAL_TALENT',
    PRESENTER: 'CONTENT_CREATOR',
    PROMOTER: 'CONTENT_CREATOR',
  };

  it('covers every emitted value and every legacy input', () => {
    expect(Object.keys(five).sort()).toEqual([...TalentCategoryValues, ...LegacyTalentCategoryValues].sort());
  });

  it.each(Object.entries(five))('shows %s as %s', (stored, shown) => {
    expect(displayTalentCategory(stored)).toBe(shown);
    expect(foldTalentCategory(stored, true)).toBe(shown);
    expect(FIVE_TALENT_CATEGORIES as readonly string[]).toContain(shown);
  });

  it('switched off, folds only the four legacy values', () => {
    for (const value of TalentCategoryValues) expect(foldTalentCategory(value, false)).toBe(value);
    expect(foldTalentCategory('DANCER', false)).toBe('COMMERCIAL_TALENT');
    expect(foldTalentCategory('PROMOTER', false)).toBe('CONTENT_CREATOR');
  });

  it('keeps a value this build does not know as sent', () => {
    expect(displayTalentCategory('STUNT_DOUBLE')).toBe('STUNT_DOUBLE');
  });

  it('folds a list once per shown category, in first-seen order', () => {
    expect(displayTalentCategories(['BEAUTY_MODEL', 'EXTRA', 'FASHION_MODEL', 'ACTOR', 'SINGER'])).toEqual([
      'MODEL',
      'ACTOR',
      'COMMERCIAL_TALENT',
    ]);
  });

  it('labels a stored value by its shown category', () => {
    const t = (key: string) => key;
    expect(talentCategoryLabel(t, 'PARTS_MODEL')).toBe('projects.role.categoryOptions.MODEL');
    expect(talentCategoryLabel(t, 'EXTRA')).toBe('projects.role.categoryOptions.ACTOR');
    expect(talentCategoryLabel(t, 'VOICE_OVER')).toBe('projects.role.categoryOptions.VOICE_OVER');
  });
});

describe('offeredCategories', () => {
  it('offers the 5 on a set-3 server and before the server is known', () => {
    expect(offeredCategories('set3')).toEqual([...FIVE_TALENT_CATEGORIES]);
    expect(offeredCategories('unknown')).toEqual([...FIVE_TALENT_CATEGORIES]);
  });

  it('offers only the ones a pre-set-3 server knows', () => {
    expect(offeredCategories('pre-set3')).toEqual(['ACTOR', 'COMMERCIAL_TALENT', 'MODEL', 'CONTENT_CREATOR']);
    expect(PRE_SET3_TALENT_CATEGORIES).toHaveLength(5);
  });

  it('folds held values into the 5, and keeps an unknown one visible after them, once', () => {
    expect(offeredCategories('set3', ['EXTRA', 'FASHION_MODEL', 'PARTS_MODEL', 'MODEL'])).toEqual([
      ...FIVE_TALENT_CATEGORIES,
    ]);
    expect(offeredCategories('set3', ['STUNT_DOUBLE', 'STUNT_DOUBLE'])).toEqual([
      ...FIVE_TALENT_CATEGORIES,
      'STUNT_DOUBLE',
    ]);
    expect(offeredCategories('pre-set3', ['MODEL', 'EXTRA'])).toEqual(['ACTOR', 'COMMERCIAL_TALENT', 'MODEL', 'CONTENT_CREATOR']);
  });

  it('never offers a value outside the 5 for a new pick, whatever is held', () => {
    const everyStored = [...TalentCategoryValues, ...LegacyTalentCategoryValues];
    for (const server of ['set3', 'pre-set3', 'unknown'] as const) {
      for (const value of offeredCategories(server, everyStored)) {
        expect(FIVE_TALENT_CATEGORIES as readonly string[]).toContain(value);
      }
    }
  });
});

describe('picking over stored values', () => {
  it('a shown category is picked when any stored value folds into it', () => {
    expect(isCategoryPicked(['FITNESS_MODEL'], 'MODEL')).toBe(true);
    expect(isCategoryPicked(['EXTRA'], 'ACTOR')).toBe(true);
    expect(isCategoryPicked(['EXTRA'], 'MODEL')).toBe(false);
  });

  it('multi-pick: unpicking drops every value shown as it; picking adds the shown value', () => {
    expect(toggleCategoryPick(['ACTOR', 'EXTRA', 'VOICE_OVER'], 'ACTOR')).toEqual(['VOICE_OVER']);
    expect(toggleCategoryPick(['BEAUTY_MODEL', 'PARTS_MODEL'], 'MODEL')).toEqual([]);
    expect(toggleCategoryPick(['ACTOR'], 'MODEL')).toEqual(['ACTOR', 'MODEL']);
  });

  it('single pick (a role): the held value stays as stored when its own chip is tapped', () => {
    expect(pickOneCategory('EXTRA', 'ACTOR')).toBe('EXTRA');
    expect(pickOneCategory('FASHION_MODEL', 'MODEL')).toBe('FASHION_MODEL');
    expect(pickOneCategory('EXTRA', 'MODEL')).toBe('MODEL');
    expect(pickOneCategory(null, 'VOICE_OVER')).toBe('VOICE_OVER');
  });

  it('a filter chip: tapping the applied one (even as an old value) clears it', () => {
    expect(toggleCategoryFilter('FASHION_MODEL', 'MODEL')).toBeUndefined();
    expect(toggleCategoryFilter('MODEL', 'MODEL')).toBeUndefined();
    expect(toggleCategoryFilter('EXTRA', 'MODEL')).toBe('MODEL');
    expect(toggleCategoryFilter(undefined, 'ACTOR')).toBe('ACTOR');
  });
});

describe('search filter payloads', () => {
  it('sends the shown category: Model as MODEL (any modeling type, §1.2), EXTRA as ACTOR', () => {
    expect(talentCategoryFilterValue('MODEL')).toBe('MODEL');
    for (const kind of MODELING_TALENT_CATEGORIES) expect(talentCategoryFilterValue(kind)).toBe('MODEL');
    expect(talentCategoryFilterValue('EXTRA')).toBe('ACTOR');
    for (const value of FIVE_TALENT_CATEGORIES) expect(talentCategoryFilterValue(value)).toBe(value);
  });

  it('MODEL matches every stored modeling value by the shared rule', () => {
    for (const stored of ['MODEL', ...MODELING_TALENT_CATEGORIES]) {
      expect(categoryMatches(talentCategoryFilterValue('MODEL'), stored)).toBe(true);
    }
  });
});

describe('the kind of modeling', () => {
  it('is asked on the profile only with the 5, on a set-3 server', () => {
    expect(modelingKindsOffered('set3')).toEqual([...MODELING_TALENT_CATEGORIES]);
    expect(modelingKindsOffered('pre-set3')).toEqual([]);
    expect(modelingKindsOffered('unknown')).toEqual([]);
  });

  it('answers like MODELING_KIND: the first kind replaces MODEL, the last one dropped restores it', () => {
    expect(toggleModelingKind(['MODEL', 'ACTOR'], 'BEAUTY_MODEL')).toEqual(['BEAUTY_MODEL', 'ACTOR']);
    expect(toggleModelingKind(['BEAUTY_MODEL', 'ACTOR'], 'PARTS_MODEL')).toEqual(['BEAUTY_MODEL', 'ACTOR', 'PARTS_MODEL']);
    expect(toggleModelingKind(['BEAUTY_MODEL', 'ACTOR', 'PARTS_MODEL'], 'BEAUTY_MODEL')).toEqual(['ACTOR', 'PARTS_MODEL']);
    expect(toggleModelingKind(['BEAUTY_MODEL', 'ACTOR'], 'BEAUTY_MODEL')).toEqual(['MODEL', 'ACTOR']);
  });

  it('labels each kind under profile.modelingKind', () => {
    expect(modelingKindLabelKey('FASHION_MODEL')).toBe('profile.modelingKind.FASHION_MODEL');
  });
});

describe('categoryPickCap', () => {
  it('never states more than the picker offers', () => {
    expect(categoryPickCap(offeredCategories('set3'))).toBe(5);
    expect(categoryPickCap(offeredCategories('set3', ['STUNT_DOUBLE']))).toBe(6);
    expect(categoryPickCap(offeredCategories('pre-set3'))).toBe(4);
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
  it('is the design\'s five (the picker list)', () => {
    expect(SETUP_TALENT_CATEGORIES).toEqual(TALENT_CATEGORY_CHOICES);
  });

  it('never offers Extra, a modeling type or a legacy value', () => {
    for (const value of ['EXTRA', 'FASHION_MODEL', 'BEAUTY_MODEL', 'FITNESS_MODEL', 'PARTS_MODEL', 'DANCER', 'SINGER', 'PRESENTER', 'PROMOTER']) {
      expect(SETUP_TALENT_CATEGORIES).not.toContain(value);
    }
  });
});
