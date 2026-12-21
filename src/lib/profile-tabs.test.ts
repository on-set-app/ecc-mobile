import { TalentCategoryValues } from '../shared/enums';

import {
  CATEGORY_TAB,
  modelKinds,
  profileTabs,
  resolveProfileTab,
  workTypeTabs,
} from './profile-tabs';

describe('profile tabs (decision 1)', () => {
  test('maps every category, with no tab for content creators and voice acting', () => {
    expect(Object.keys(CATEGORY_TAB).sort()).toEqual([...TalentCategoryValues].sort());
    expect(CATEGORY_TAB.ACTOR).toBe('acting');
    expect(CATEGORY_TAB.EXTRA).toBe('acting');
    expect(CATEGORY_TAB.COMMERCIAL_TALENT).toBe('commercial');
    for (const model of ['MODEL', 'FASHION_MODEL', 'BEAUTY_MODEL', 'FITNESS_MODEL', 'PARTS_MODEL'] as const) {
      expect(CATEGORY_TAB[model]).toBe('modeling');
    }
    expect(CATEGORY_TAB.CONTENT_CREATOR).toBeNull();
    expect(CATEGORY_TAB.VOICE_OVER).toBeNull();
  });

  test('Overview always comes first', () => {
    expect(profileTabs([])).toEqual(['overview']);
    expect(profileTabs(['CONTENT_CREATOR', 'VOICE_OVER'])).toEqual(['overview']);
  });

  test('one tab per work type, in screen order whatever the pick order', () => {
    expect(profileTabs(['FASHION_MODEL', 'COMMERCIAL_TALENT', 'ACTOR'])).toEqual([
      'overview',
      'acting',
      'commercial',
      'modeling',
    ]);
  });

  test('several categories of one work type open one tab', () => {
    expect(workTypeTabs(['ACTOR', 'EXTRA'])).toEqual(['acting']);
    expect(workTypeTabs(['FASHION_MODEL', 'FITNESS_MODEL', 'MODEL'])).toEqual(['modeling']);
  });

  test('a removed work type takes its selected tab with it', () => {
    expect(resolveProfileTab('modeling', ['overview', 'acting'])).toBe('overview');
    expect(resolveProfileTab('acting', ['overview', 'acting'])).toBe('acting');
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
