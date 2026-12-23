import { ExternalCreditInput } from '../shared/dto/talent';

import { creditFormatBody, creditFormatLabel, isProjectTypeRefusal } from './credit-format';
import type { ProjectTypeIndexEntry } from './project-type-store';

const SHORT: ProjectTypeIndexEntry = {
  id: 'pt1',
  key: 'short-film',
  label: { en: 'Short film', ar: 'فيلم قصير' },
  archived: true,
  legacyType: null,
  groupSlug: 'film',
};
const INDEX = new Map([[SHORT.key, SHORT]]);

describe('a credit\u2019s format and billing (B9)', () => {
  test('the format reads from the list, archived types included', () => {
    expect(creditFormatLabel('short-film', INDEX, 'en')).toBe('Short film');
    expect(creditFormatLabel('short-film', INDEX, 'ar')).toBe('فيلم قصير');
  });

  test('no key, or a key the list does not hold: no format on the line', () => {
    expect(creditFormatLabel(null, INDEX, 'en')).toBeNull();
    expect(creditFormatLabel(undefined, INDEX, 'en')).toBeNull();
    expect(creditFormatLabel('gone', INDEX, 'en')).toBeNull();
  });

  test('only the chosen keys are sent', () => {
    expect(creditFormatBody({ projectTypeKey: null, billing: null })).toEqual({});
    expect(creditFormatBody({ projectTypeKey: 'short-film', billing: null })).toEqual({ projectTypeKey: 'short-film' });
    expect(creditFormatBody({ projectTypeKey: null, billing: 'SUPPORTING' })).toEqual({ billing: 'SUPPORTING' });
    expect(
      ExternalCreditInput.parse({ title: 'The Silent Room', ...creditFormatBody({ projectTypeKey: null, billing: 'LEAD' }) }),
    ).toEqual({ title: 'The Silent Room', billing: 'LEAD' });
  });

  test('PROJECT_TYPE_INVALID is the format refusal', () => {
    expect(isProjectTypeRefusal({ code: 'PROJECT_TYPE_INVALID' })).toBe(true);
    expect(isProjectTypeRefusal({ code: 'VALIDATION_FAILED' })).toBe(false);
  });
});
