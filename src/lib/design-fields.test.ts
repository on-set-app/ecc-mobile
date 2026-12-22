import { UpdateTalentProfileInput, type TalentPublicView } from '../shared/dto/talent';

import {
  changedDesignFields,
  DESIGN_EDITOR_FIELDS,
  DESIGN_FIELDS,
  designFieldsDraft,
  designFieldsPatch,
  knowsDesignFields,
  pickOrClear,
  toggleValue,
  type DesignFieldsDraft,
} from './design-fields';

// The PATCH body the design field editors send (UX phase B9): the changed
// keys only, null to erase a single answer, a whole list to replace one.

const STORED: Partial<TalentPublicView> = {
  nationality: 'EG',
  facialHair: 'SHORT_BEARD',
  remoteWork: true,
  workSchedule: 'FLEXIBLE',
  actingExperience: 'INTERMEDIATE',
  commercialExperience: null,
  modelingExperience: 'BEGINNER',
  specializations: ['FILM_TV', 'COMMERCIAL_ACTING'],
  actingGenres: ['DRAMA', 'COMEDY'],
  rolePreferences: ['LEAD'],
  modelingPreferences: [],
  onCameraSpeaking: true,
  preferredIndustries: ['RETAIL'],
  contentTypes: ['UGC'],
};

function opened(): DesignFieldsDraft {
  return designFieldsDraft(STORED);
}

describe('the PATCH body: only what changed', () => {
  test('nothing changed: nothing to send', () => {
    expect(designFieldsPatch(opened(), opened())).toEqual({ status: 'unchanged' });
  });

  test('one single answer changed: only that key goes', () => {
    const draft = { ...opened(), workSchedule: 'EVENINGS' as const };
    expect(designFieldsPatch(draft, opened())).toEqual({ status: 'ok', patch: { workSchedule: 'EVENINGS' } });
  });

  test('a cleared single answer goes as null (erase)', () => {
    const draft = { ...opened(), facialHair: null, remoteWork: null, nationality: null };
    const result = designFieldsPatch(draft, opened());
    expect(result).toEqual({ status: 'ok', patch: { nationality: null, facialHair: null, remoteWork: null } });
  });

  test('a changed list goes whole (replace), and an emptied one as []', () => {
    const draft = { ...opened(), actingGenres: ['DRAMA', 'HORROR'] as const, contentTypes: [] };
    const result = designFieldsPatch(draft, opened());
    expect(result).toEqual({ status: 'ok', patch: { actingGenres: ['DRAMA', 'HORROR'], contentTypes: [] } });
  });

  test('a list in another order is not a change', () => {
    const draft = { ...opened(), specializations: ['COMMERCIAL_ACTING', 'FILM_TV'] as const };
    expect(designFieldsPatch(draft, opened())).toEqual({ status: 'unchanged' });
  });

  test('no other profile key ever rides along (an older server may refuse unknown keys)', () => {
    const draft: DesignFieldsDraft = {
      ...opened(),
      nationality: 'SA',
      onCameraSpeaking: false,
      modelingPreferences: ['EDITORIAL'],
    };
    const result = designFieldsPatch(draft, opened());
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(Object.keys(result.patch).sort()).toEqual(['modelingPreferences', 'nationality', 'onCameraSpeaking']);
    }
  });

  test('the body passes the shared update schema (nationality as an upper-case code)', () => {
    const draft = { ...opened(), nationality: 'AE' };
    const result = designFieldsPatch(draft, opened());
    expect(result).toEqual({ status: 'ok', patch: { nationality: 'AE' } });
    expect(UpdateTalentProfileInput.safeParse({ nationality: 'ae' }).data).toEqual({ nationality: 'AE' });
    expect(UpdateTalentProfileInput.safeParse({ nationality: 'XX' }).success).toBe(false);
  });

  test('every editor writes only its own fields, and together they cover every field once', () => {
    const all = Object.values(DESIGN_EDITOR_FIELDS).flat();
    expect([...all].sort()).toEqual([...DESIGN_FIELDS].sort());
    expect(new Set(all).size).toBe(all.length);
  });

  test('changedDesignFields names the changed keys in the editors\u2019 order', () => {
    const draft = { ...opened(), contentTypes: [], facialHair: 'GOATEE' as const };
    expect(changedDesignFields(draft, opened())).toEqual(['facialHair', 'contentTypes']);
  });
});

describe('absent fields (an older server) read as not said', () => {
  test('a view with none of the keys gives an empty draft', () => {
    const draft = designFieldsDraft({});
    for (const field of DESIGN_FIELDS) {
      const value = draft[field];
      if (Array.isArray(value)) expect(value).toEqual([]);
      else expect(value).toBeNull();
    }
  });

  test('values this build does not know are dropped, never written back', () => {
    const draft = designFieldsDraft({
      facialHair: 'MUTTON_CHOPS' as never,
      actingGenres: ['DRAMA', 'MUSICAL' as never, 'DRAMA'],
      nationality: 'zz',
    });
    expect(draft.facialHair).toBeNull();
    expect(draft.actingGenres).toEqual(['DRAMA']);
    expect(draft.nationality).toBeNull();
  });

  test('knowsDesignFields: a B9 server always sends the lists', () => {
    expect(knowsDesignFields({})).toBe(false);
    expect(knowsDesignFields({ specializations: [] })).toBe(true);
  });
});

describe('chip helpers', () => {
  test('toggleValue adds and removes', () => {
    expect(toggleValue(['A'], 'B')).toEqual(['A', 'B']);
    expect(toggleValue(['A', 'B'], 'A')).toEqual(['B']);
  });

  test('pickOrClear: the chosen answer again clears it', () => {
    expect(pickOrClear(null, 'X')).toBe('X');
    expect(pickOrClear('X', 'X')).toBeNull();
    expect(pickOrClear(true, false)).toBe(false);
  });
});
