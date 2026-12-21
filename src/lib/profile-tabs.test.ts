import { TalentCategoryValues } from '../shared/enums';
import { CATEGORY_TAB, talentTabs } from '../shared/taxonomy/profile';

import { modelKinds, PROFILE_TAB_LABEL_KEYS, profileTabs, resolveProfileTab } from './profile-tabs';

describe('profile tabs (decision 1)', () => {
  test('the shared mapping covers every category, with no tab for content creators and voice acting', () => {
    expect(Object.keys(CATEGORY_TAB).sort()).toEqual([...TalentCategoryValues].sort());
    expect(CATEGORY_TAB.ACTOR).toBe('ACTING');
    expect(CATEGORY_TAB.EXTRA).toBe('ACTING');
    expect(CATEGORY_TAB.COMMERCIAL_TALENT).toBe('COMMERCIAL');
    for (const model of ['MODEL', 'FASHION_MODEL', 'BEAUTY_MODEL', 'FITNESS_MODEL', 'PARTS_MODEL'] as const) {
      expect(CATEGORY_TAB[model]).toBe('MODELING');
    }
    expect(CATEGORY_TAB.CONTENT_CREATOR).toBeNull();
    expect(CATEGORY_TAB.VOICE_OVER).toBeNull();
  });

  test('retired categories open no tab', () => {
    expect(talentTabs(['DANCER', 'SINGER', 'PRESENTER', 'PROMOTER'])).toEqual([]);
  });

  test('Overview always comes first', () => {
    expect(profileTabs([])).toEqual(['OVERVIEW']);
    expect(profileTabs(['CONTENT_CREATOR', 'VOICE_OVER'])).toEqual(['OVERVIEW']);
  });

  test('one tab per work type, in tab order whatever the pick order', () => {
    expect(profileTabs(['FASHION_MODEL', 'COMMERCIAL_TALENT', 'ACTOR'])).toEqual([
      'OVERVIEW',
      'ACTING',
      'COMMERCIAL',
      'MODELING',
    ]);
  });

  test('several categories of one work type open one tab', () => {
    expect(talentTabs(['ACTOR', 'EXTRA'])).toEqual(['ACTING']);
    expect(talentTabs(['FASHION_MODEL', 'FITNESS_MODEL', 'MODEL'])).toEqual(['MODELING']);
  });

  test('every screen tab has a label', () => {
    expect(Object.keys(PROFILE_TAB_LABEL_KEYS).sort()).toEqual(['ACTING', 'COMMERCIAL', 'MODELING', 'OVERVIEW']);
  });

  test('a removed work type takes its selected tab with it', () => {
    expect(resolveProfileTab('MODELING', ['OVERVIEW', 'ACTING'])).toBe('OVERVIEW');
    expect(resolveProfileTab('ACTING', ['OVERVIEW', 'ACTING'])).toBe('ACTING');
  });

  test('model kinds: the specific kinds in picker order, MODEL only alone', () => {
    expect(modelKinds(['FITNESS_MODEL', 'ACTOR', 'FASHION_MODEL'])).toEqual([
      'FASHION_MODEL',
      'FITNESS_MODEL',
    ]);
    expect(modelKinds(['MODEL', 'BEAUTY_MODEL'])).toEqual(['BEAUTY_MODEL']);
    expect(modelKinds(['MODEL'])).toEqual(['MODEL']);
    expect(modelKinds(['ACTOR'])).toEqual([]);
  });
});
