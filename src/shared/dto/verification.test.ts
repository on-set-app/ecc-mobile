import {
  VERIFICATION_PRODUCER_KINDS,
  VERIFICATION_PRODUCER_LEGACY_KINDS,
  VERIFICATION_TWO_SIDED_KINDS,
  VerificationKindValues,
  isVerificationLinkKind,
  producerEntityTypeForGroup,
} from '../enums';
import { CreateProducerProfileInput } from './producer';
import {
  CreateVerificationInput,
  VerificationSummaryResult,
  isTaxIdNumber,
  normalizeTaxIdNumber,
} from './verification';

// Round 4 set 2 — the producer verification port (ecc-backend PR #17 names).

describe('verification kinds', () => {
  it.each(['TAX_ID', 'REPRESENTATIVE_ID', 'BUSINESS_LICENSE', 'AGENCY_CREDENTIALS'] as const)(
    '%s is a producer document kind',
    (kind) => {
      expect(VerificationKindValues).toContain(kind);
      expect(VERIFICATION_PRODUCER_KINDS).toContain(kind);
      expect(VERIFICATION_PRODUCER_LEGACY_KINDS).not.toContain(kind);
      expect(isVerificationLinkKind(kind)).toBe(false);
    },
  );

  it('has two two-sided kinds: the national ID and the representative ID', () => {
    expect([...VERIFICATION_TWO_SIDED_KINDS].sort()).toEqual(['NATIONAL_ID', 'REPRESENTATIVE_ID']);
  });
});

describe('producerEntityTypeForGroup', () => {
  it.each([
    ['studio', 'COMPANY'],
    ['brand', 'COMPANY'],
    ['agency', 'COMPANY'],
    ['freelance', 'INDIVIDUAL'],
  ] as const)('%s is %s', (group, entity) => {
    expect(producerEntityTypeForGroup(group)).toBe(entity);
  });
});

describe('CreateProducerProfileInput.entityType', () => {
  const base = { companyName: 'Nile Pictures', companyType: 'studio', city: 'Cairo', governorate: 'Cairo' };

  it('is optional', () => {
    expect(CreateProducerProfileInput.safeParse(base).success).toBe(true);
  });

  it('accepts the two entity types and nothing else', () => {
    expect(CreateProducerProfileInput.safeParse({ ...base, entityType: 'COMPANY' }).success).toBe(true);
    expect(CreateProducerProfileInput.safeParse({ ...base, entityType: 'PERSON' }).success).toBe(false);
  });
});

describe('tax ID number', () => {
  it.each([
    ['123456789', '123456789'],
    ['123-456-789', '123456789'],
    ['123 456 789', '123456789'],
    [' 123 - 456 - 789 ', '123456789'],
    ['١٢٣٤٥٦٧٨٩', '123456789'],
    ['١٢٣-٤٥٦-٧٨٩', '123456789'],
    ['۱۲۳۴۵۶۷۸۹', '123456789'],
    // A minus sign (U+2212) typed for the dash, and the direction marks an
    // Arabic keyboard or a paste leaves around digits.
    ['123\u2212456\u2212789', '123456789'],
    ['\u200f123-456-789\u200e', '123456789'],
    ['\u202b123456789\u202c', '123456789'],
    ['\u2067123 456 789\u2069\u061c', '123456789'],
  ])('normalises %j', (raw, digits) => {
    expect(normalizeTaxIdNumber(raw)).toBe(digits);
    expect(isTaxIdNumber(raw)).toBe(true);
  });

  it.each([[''], ['12345678'], ['1234567890'], ['12345678a'], ['123.456.789'], ['---']])(
    'refuses %j',
    (raw) => {
      expect(isTaxIdNumber(raw)).toBe(false);
    },
  );
});

describe('CreateVerificationInput (round 4 set 2)', () => {
  it('sends a TAX_ID with its number normalised', () => {
    const parsed = CreateVerificationInput.parse({
      kind: 'TAX_ID',
      documentKey: 'private/identity/u1/a.jpg',
      taxIdNumber: '١٢٣-٤٥٦-٧٨٩',
    });
    expect(parsed.taxIdNumber).toBe('123456789');
  });

  it('refuses a TAX_ID without the number, or with a wrong-length one', () => {
    const base = { kind: 'TAX_ID', documentKey: 'k' };
    expect(CreateVerificationInput.safeParse(base).success).toBe(false);
    expect(CreateVerificationInput.safeParse({ ...base, taxIdNumber: '12345678' }).success).toBe(false);
  });

  it('refuses taxIdNumber on any other kind', () => {
    const result = CreateVerificationInput.safeParse({
      kind: 'COMMERCIAL_REGISTRY',
      documentKey: 'k',
      taxIdNumber: '123456789',
    });
    expect(result.success).toBe(false);
  });

  it('needs both sides of the representative ID', () => {
    expect(CreateVerificationInput.safeParse({ kind: 'REPRESENTATIVE_ID', documentKey: 'a' }).success).toBe(false);
    expect(
      CreateVerificationInput.safeParse({ kind: 'REPRESENTATIVE_ID', documentKey: 'a', backKey: 'b' }).success,
    ).toBe(true);
  });

  it.each(['REPRESENTATIVE_ID', 'NATIONAL_ID'] as const)('refuses the same upload as both sides of %s', (kind) => {
    expect(CreateVerificationInput.safeParse({ kind, documentKey: 'a', backKey: 'a' }).success).toBe(false);
  });

  it.each(['BUSINESS_LICENSE', 'AGENCY_CREDENTIALS', 'PASSPORT'] as const)('%s is one upload', (kind) => {
    expect(CreateVerificationInput.safeParse({ kind, documentKey: 'a' }).success).toBe(true);
    expect(CreateVerificationInput.safeParse({ kind, documentKey: 'a', backKey: 'b' }).success).toBe(false);
  });
});

describe('VerificationSummaryResult', () => {
  it('reads the documented shape', () => {
    const body = {
      state: 'APPROVED',
      approvedAt: '2026-12-01T10:00:00.000Z',
      expiresAt: '2027-12-01T10:00:00.000Z',
      missingKinds: [],
    };
    expect(VerificationSummaryResult.parse(body)).toEqual(body);
  });

  it('lists both identity kinds for an individual with nothing filed', () => {
    const parsed = VerificationSummaryResult.parse({
      state: 'NOT_SUBMITTED',
      approvedAt: null,
      expiresAt: null,
      missingKinds: ['NATIONAL_ID', 'PASSPORT'],
    });
    expect(parsed.missingKinds).toEqual(['NATIONAL_ID', 'PASSPORT']);
  });
});
