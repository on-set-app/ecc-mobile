import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';
import { ROLE_CRITERIA } from '../shared/dto/role-criteria';

import {
  VALUE_LISTS,
  criterionLabelKey,
  knowsProfileExtras,
  knowsValueLists,
  offeredValues,
  valueLabelKey,
  type ValueList,
} from './value-lists';

type Tree = { readonly [key: string]: string | Tree };

function lookup(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

const LISTS = Object.keys(VALUE_LISTS) as ValueList[];

describe('value list labels', () => {
  it.each(LISTS)('names every %s value in English and Arabic', (list) => {
    for (const value of VALUE_LISTS[list]) {
      const key = valueLabelKey(list, value as never);
      expect([key, lookup(en as Tree, key)]).toEqual([key, expect.any(String)]);
      expect([key, lookup(ar as Tree, key)]).toEqual([key, expect.any(String)]);
    }
  });

  it('has no label for a value the lists do not hold', () => {
    const values = (en as unknown as { values: Record<string, Record<string, string>> }).values;
    for (const list of LISTS) {
      expect(Object.keys(values[list] ?? {}).sort()).toEqual([...VALUE_LISTS[list]].sort());
    }
  });

  it('names every role criterion in English and Arabic', () => {
    for (const criterion of ROLE_CRITERIA) {
      const key = criterionLabelKey(criterion);
      expect(lookup(en as Tree, key)).toEqual(expect.any(String));
      expect(lookup(ar as Tree, key)).toEqual(expect.any(String));
    }
  });
});

describe('offeredValues', () => {
  it('offers the whole list to a server that knows it', () => {
    expect(offeredValues('gender', true)).toEqual(['FEMALE', 'MALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY']);
    expect(offeredValues('build', true)).toEqual(['SLIM', 'AVERAGE', 'ATHLETIC', 'BROAD']);
  });

  it('leaves out what a server before B3a refuses', () => {
    expect(offeredValues('gender', false)).toEqual(['FEMALE', 'MALE', 'PREFER_NOT_TO_SAY']);
    expect(offeredValues('availability', false)).toEqual(['OPEN', 'NOT_AVAILABLE']);
    expect(offeredValues('travel', false)).toEqual(['ALL_EGYPT', 'OWN_GOVERNORATE']);
    expect(offeredValues('visibility', false)).toEqual(['PUBLIC', 'HIDDEN']);
    expect(offeredValues('eyeColor', false)).not.toContain('BLACK');
    expect(offeredValues('hairColor', false)).toEqual(['BLACK', 'BROWN', 'BLONDE', 'RED', 'GREY']);
    expect(offeredValues('build', false)).toEqual([]);
    expect(offeredValues('clothingSize', false)).toEqual(VALUE_LISTS.clothingSize);
  });
});

describe('server feature detection', () => {
  it('knows the B3a lists by travelGovernorates', () => {
    expect(knowsValueLists({ travelGovernorates: [] })).toBe(true);
    expect(knowsValueLists({})).toBe(false);
  });

  it('knows the B3b extras by inseamCm', () => {
    expect(knowsProfileExtras({ inseamCm: null })).toBe(true);
    expect(knowsProfileExtras({})).toBe(false);
  });
});
