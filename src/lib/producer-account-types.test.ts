import { PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, type ProducerAccountTypeTaxonomyView } from '../shared/taxonomy/producer-account-types';
import {
  accountGroupEntityType,
  accountTypeChoiceNeeded,
  accountTypeLabel,
  accountTypeMissing,
  activeAccountTypes,
  editableAccountGroups,
  producerAccountGroupOf,
  producerAccountGroupOrder,
  resolveAccountTypeKey,
} from './producer-account-types';

const label = (en: string) => ({ en, ar: `${en} (ar)` });

/** The seed with Agency grown to three types, one of them archived. */
const MANY: ProducerAccountTypeTaxonomyView = {
  revision: 4,
  groups: PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED.groups.map((g) =>
    g.group === 'AGENCY'
      ? {
          ...g,
          types: [
            ...g.types,
            { id: 'a2', key: 'CASTING_AGENCY', label: label('Casting agency'), archived: false },
            { id: 'a3', key: 'OLD_AGENCY', label: label('Old agency'), archived: true },
          ],
        }
      : g,
  ),
};

describe('the bundled seed (Agreed changes: one default type per group)', () => {
  it('lists all four groups with their default type', () => {
    expect(producerAccountGroupOrder(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED)).toEqual([
      'PRODUCTION_COMPANY',
      'BRAND',
      'AGENCY',
      'INDEPENDENT',
    ]);
    expect(activeAccountTypes(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'AGENCY').map((t) => t.key)).toEqual([
      'ADVERTISING_AGENCY',
    ]);
  });

  it('decides entityType by group: independent is a person, the rest companies', () => {
    expect(accountGroupEntityType(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'INDEPENDENT')).toBe('INDIVIDUAL');
    expect(accountGroupEntityType(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'BRAND')).toBe('COMPANY');
  });
});

describe('one type per group', () => {
  it('needs no choice and implies the only type', () => {
    expect(accountTypeChoiceNeeded(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'PRODUCTION_COMPANY')).toBe(false);
    expect(resolveAccountTypeKey(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'PRODUCTION_COMPANY', null)).toBe(
      'MEDIA_PRODUCTION_HOUSE',
    );
    expect(accountTypeMissing(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'BRAND', null)).toBe(false);
  });

  it('drops a pick from another group in favour of the only type', () => {
    expect(resolveAccountTypeKey(PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, 'BRAND', 'PRODUCER')).toBe('BRAND');
  });
});

describe('several types in a group', () => {
  it('offers the active ones only and asks for a pick', () => {
    expect(activeAccountTypes(MANY, 'AGENCY').map((t) => t.key)).toEqual([
      'ADVERTISING_AGENCY',
      'CASTING_AGENCY',
    ]);
    expect(accountTypeChoiceNeeded(MANY, 'AGENCY')).toBe(true);
    expect(resolveAccountTypeKey(MANY, 'AGENCY', null)).toBeUndefined();
    expect(accountTypeMissing(MANY, 'AGENCY', null)).toBe(true);
  });

  it('keeps an active pick and refuses an archived one', () => {
    expect(resolveAccountTypeKey(MANY, 'AGENCY', 'CASTING_AGENCY')).toBe('CASTING_AGENCY');
    expect(resolveAccountTypeKey(MANY, 'AGENCY', 'OLD_AGENCY')).toBeUndefined();
  });

  it('a group with no active type sends none (the server gives its default)', () => {
    const empty: ProducerAccountTypeTaxonomyView = {
      revision: 1,
      groups: [{ ...PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED.groups[0], types: [] }],
    };
    expect(resolveAccountTypeKey(empty, 'PRODUCTION_COMPANY', null)).toBeUndefined();
    expect(accountTypeMissing(empty, 'PRODUCTION_COMPANY', null)).toBe(false);
  });
});

describe('accountTypeLabel', () => {
  it('names any stored key, archived included, and hides an unknown one', () => {
    expect(accountTypeLabel(MANY, 'OLD_AGENCY', 'en')).toBe('Old agency');
    expect(accountTypeLabel(MANY, 'CASTING_AGENCY', 'ar')).toBe('Casting agency (ar)');
    expect(accountTypeLabel(MANY, 'NOPE', 'en')).toBeNull();
    expect(accountTypeLabel(MANY, undefined, 'en')).toBeNull();
  });
});

describe('producerAccountGroupOf', () => {
  it('reads the server field, or derives the group from companyType (older server)', () => {
    expect(producerAccountGroupOf({ companyType: 'studio', accountGroup: 'BRAND' })).toBe('BRAND');
    expect(producerAccountGroupOf({ companyType: 'freelance' })).toBe('INDEPENDENT');
    expect(producerAccountGroupOf({ companyType: 'studio' })).toBe('PRODUCTION_COMPANY');
    expect(producerAccountGroupOf({ companyType: 'agency' })).toBe('AGENCY');
  });
});

describe('editableAccountGroups (Edit profile)', () => {
  it('locks the group once the producer is verified', () => {
    expect(editableAccountGroups({ taxonomy: MANY, current: 'AGENCY', verified: true })).toEqual(['AGENCY']);
  });

  it('offers every group, entity type flips included, before verification', () => {
    expect(editableAccountGroups({ taxonomy: MANY, current: 'AGENCY', verified: false })).toEqual([
      'PRODUCTION_COMPANY',
      'BRAND',
      'AGENCY',
      'INDEPENDENT',
    ]);
  });
});
