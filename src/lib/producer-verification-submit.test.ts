import {
  calendarDate,
  hasPendingFor,
  producerSubmitFailure,
  producerSubmitFields,
  producerSubmitForm,
  producerSubmitKinds,
  producerSubmitSchemaFailure,
  submitGateKinds,
  validateProducerSubmission,
  type ProducerSubmitDraft,
} from './producer-verification-submit';
import { parseVerificationChecks } from './verification-checks';

function draft(over: Partial<ProducerSubmitDraft> = {}): ProducerSubmitDraft {
  return { kind: null, documentUrl: '', frontUri: null, backUri: null, taxIdNumber: '', ...over };
}

describe('producerSubmitKinds (the ?kind= param)', () => {
  it('reads one kind', () => {
    expect(producerSubmitKinds('TAX_ID')).toEqual(['TAX_ID']);
  });

  it('reads several kinds, in order', () => {
    expect(producerSubmitKinds('TAX_ID,COMMERCIAL_REGISTRY')).toEqual(['TAX_ID', 'COMMERCIAL_REGISTRY']);
  });

  it('never a passport: it no longer counts for a producer (an old link keeps the national ID)', () => {
    expect(producerSubmitKinds('PASSPORT,NATIONAL_ID')).toEqual(['NATIONAL_ID']);
    expect(producerSubmitKinds('PASSPORT')).toEqual([]);
  });

  it('drops what is not a kind a producer can file, and repeats', () => {
    expect(producerSubmitKinds('TAX_ID,NOTARY_DEED,TAX_ID,')).toEqual(['TAX_ID']);
    expect(producerSubmitKinds(['REPRESENTATIVE_ID', 'TAX_ID'])).toEqual(['REPRESENTATIVE_ID']);
  });

  it.each([[undefined], [''], ['nope']])('is empty for %j', (value) => {
    expect(producerSubmitKinds(value)).toEqual([]);
  });
});

describe('producerSubmitForm (what the form opens on)', () => {
  it('one kind from the checklist: that document, no picker', () => {
    expect(producerSubmitForm({ kind: 'TAX_ID' }, 'COMPANY')).toEqual({
      mode: 'form',
      legacy: false,
      asked: ['TAX_ID'],
      offered: ['TAX_ID'],
      preselected: 'TAX_ID',
    });
  });

  it.each<[string | string[]]>([['PASSPORT'], [['PASSPORT']], ['PASSPORT,PASSPORT']])(
    'an individual\'s old passport link %j opens the national ID form',
    (kind) => {
      expect(producerSubmitForm({ kind }, 'INDIVIDUAL')).toEqual({
        mode: 'form',
        legacy: false,
        asked: ['NATIONAL_ID'],
        offered: ['NATIONAL_ID'],
        preselected: 'NATIONAL_ID',
      });
    },
  );

  it.each([['COMPANY'], [null]] as const)('a passport link on a %s account is not mapped', (entityType) => {
    expect(producerSubmitForm({ kind: 'PASSPORT' }, entityType)).toEqual({ mode: 'redirect' });
  });

  it('an old "passport or national ID" link opens the national ID form, no picker', () => {
    expect(producerSubmitForm({ kind: 'PASSPORT,NATIONAL_ID' }, 'INDIVIDUAL')).toEqual({
      mode: 'form',
      legacy: false,
      asked: ['NATIONAL_ID'],
      offered: ['NATIONAL_ID'],
      preselected: 'NATIONAL_ID',
    });
  });

  it('no kind at all (an old link): the set-1 picker, nothing preselected', () => {
    expect(producerSubmitForm({}, 'COMPANY')).toEqual({
      mode: 'form',
      legacy: true,
      asked: [],
      offered: ['FILM_SYNDICATE', 'COMMERCIAL_REGISTRY', 'PORTFOLIO_URL', 'REFERENCE'],
      preselected: null,
    });
  });

  it('old server, Resubmit: the set-1 picker with the rejected kind preselected, not locked to it', () => {
    expect(producerSubmitForm({ kind: 'PORTFOLIO_URL', legacy: '1' }, null)).toEqual({
      mode: 'form',
      legacy: true,
      asked: [],
      offered: ['FILM_SYNDICATE', 'COMMERCIAL_REGISTRY', 'PORTFOLIO_URL', 'REFERENCE'],
      preselected: 'PORTFOLIO_URL',
    });
  });

  it('old server, Resubmit of a kind that picker does not hold: nothing preselected', () => {
    expect(producerSubmitForm({ kind: 'TAX_ID', legacy: '1' }, null)).toMatchObject({
      legacy: true,
      preselected: null,
    });
  });

  it('drops a kind that is not for the account\'s entity type', () => {
    expect(producerSubmitForm({ kind: 'TAX_ID,NATIONAL_ID' }, 'INDIVIDUAL')).toMatchObject({
      asked: ['NATIONAL_ID'],
      offered: ['NATIONAL_ID'],
      preselected: 'NATIONAL_ID',
    });
  });

  it.each([
    ['TAX_ID', 'INDIVIDUAL'],
    ['REPRESENTATIVE_ID', 'INDIVIDUAL'],
    ['COMMERCIAL_REGISTRY', 'INDIVIDUAL'],
    ['NATIONAL_ID,PASSPORT', 'COMPANY'],
    ['nope', 'COMPANY'],
  ] as const)('%s on a %s account: back to the status page', (kind, entityType) => {
    expect(producerSubmitForm({ kind }, entityType)).toEqual({ mode: 'redirect' });
  });

  it('a retired kind the summary may name is kept for either entity type', () => {
    expect(producerSubmitForm({ kind: 'FILM_SYNDICATE' }, 'INDIVIDUAL')).toMatchObject({ asked: ['FILM_SYNDICATE'] });
    expect(producerSubmitForm({ kind: 'FILM_SYNDICATE' }, 'COMPANY')).toMatchObject({ asked: ['FILM_SYNDICATE'] });
  });

  it('does not judge the kind when the entity type is not known', () => {
    expect(producerSubmitForm({ kind: 'TAX_ID' }, null)).toMatchObject({ asked: ['TAX_ID'], legacy: false });
  });
});

describe('calendarDate', () => {
  it('reads a date-only value as that calendar day, wherever the device is', () => {
    const day = calendarDate('2027-01-05');
    expect(day).toBeInstanceOf(Date);
    expect([(day as Date).getFullYear(), (day as Date).getMonth(), (day as Date).getDate()]).toEqual([2027, 0, 5]);
  });

  it('leaves a full timestamp as it is', () => {
    expect(calendarDate('2027-01-05T10:00:00.000Z')).toBe('2027-01-05T10:00:00.000Z');
  });
});

describe('producerSubmitFields', () => {
  it.each([
    ['TAX_ID', { link: false, taxId: true, twoSided: false }],
    ['REPRESENTATIVE_ID', { link: false, taxId: false, twoSided: true }],
    ['NATIONAL_ID', { link: false, taxId: false, twoSided: true }],
    ['PASSPORT', { link: false, taxId: false, twoSided: false }],
    ['BUSINESS_LICENSE', { link: false, taxId: false, twoSided: false }],
    ['AGENCY_CREDENTIALS', { link: false, taxId: false, twoSided: false }],
    ['COMMERCIAL_REGISTRY', { link: false, taxId: false, twoSided: false }],
    ['PORTFOLIO_URL', { link: true, taxId: false, twoSided: false }],
  ] as const)('%s', (kind, fields) => {
    expect(producerSubmitFields(kind)).toEqual(fields);
  });
});

describe('validateProducerSubmission', () => {
  it('needs a kind', () => {
    expect(validateProducerSubmission(draft())).toEqual({ kind: 'verifyProducer.errors.kind' });
  });

  it('a single-sided document needs its one upload', () => {
    expect(validateProducerSubmission(draft({ kind: 'BUSINESS_LICENSE' }))).toEqual({
      front: 'verifyProducer.errors.document',
    });
    expect(validateProducerSubmission(draft({ kind: 'PASSPORT', frontUri: 'file://a.jpg' }))).toEqual({});
  });

  it.each(['REPRESENTATIVE_ID', 'NATIONAL_ID'] as const)('%s needs the front and the back', (kind) => {
    expect(validateProducerSubmission(draft({ kind }))).toEqual({
      front: 'verifyProducer.errors.front',
      back: 'verifyProducer.errors.back',
    });
    expect(validateProducerSubmission(draft({ kind, frontUri: 'file://a.jpg' }))).toEqual({
      back: 'verifyProducer.errors.back',
    });
    expect(validateProducerSubmission(draft({ kind, frontUri: 'file://a.jpg', backUri: 'file://b.jpg' }))).toEqual({});
  });

  it('refuses the same photo as both sides', () => {
    expect(
      validateProducerSubmission(draft({ kind: 'REPRESENTATIVE_ID', frontUri: 'file://a.jpg', backUri: 'file://a.jpg' })),
    ).toEqual({ back: 'verifyProducer.errors.sameSides' });
  });

  it.each([['123456789'], ['123-456-789'], ['١٢٣ ٤٥٦ ٧٨٩']])('accepts the tax ID %j', (taxIdNumber) => {
    expect(validateProducerSubmission(draft({ kind: 'TAX_ID', frontUri: 'file://a.jpg', taxIdNumber }))).toEqual({});
  });

  it.each([[''], ['12345678'], ['1234567890'], ['12345678x']])('refuses the tax ID %j', (taxIdNumber) => {
    expect(validateProducerSubmission(draft({ kind: 'TAX_ID', frontUri: 'file://a.jpg', taxIdNumber }))).toEqual({
      taxId: 'verifyProducer.errors.taxId',
    });
  });

  it('reports the number and the document together', () => {
    expect(validateProducerSubmission(draft({ kind: 'TAX_ID' }))).toEqual({
      taxId: 'verifyProducer.errors.taxId',
      front: 'verifyProducer.errors.document',
    });
  });

  it('a link kind needs a web link', () => {
    expect(validateProducerSubmission(draft({ kind: 'PORTFOLIO_URL', documentUrl: 'imdb' }))).toEqual({
      url: 'verifyProducer.errors.url',
    });
    expect(validateProducerSubmission(draft({ kind: 'PORTFOLIO_URL', documentUrl: 'javascript:alert(1)' }))).toEqual({
      url: 'verifyProducer.errors.url',
    });
    expect(validateProducerSubmission(draft({ kind: 'PORTFOLIO_URL', documentUrl: ' https://imdb.com/x ' }))).toEqual({});
  });
});

describe('producerSubmitFailure', () => {
  it('already approved: says when it can be renewed', () => {
    expect(
      producerSubmitFailure({
        code: 'VERIFICATION_ALREADY_APPROVED',
        params: { kind: 'TAX_ID', renewableFrom: '2027-11-01T00:00:00.000Z' },
      }),
    ).toEqual({
      field: 'form',
      key: 'verifyProducer.errors.alreadyApprovedFrom',
      date: '2027-11-01T00:00:00.000Z',
    });
  });

  it.each([[undefined], [{}], [{ renewableFrom: 'later' }], [{ renewableFrom: 5 }]])(
    'already approved without a readable date (%j)',
    (params) => {
      expect(producerSubmitFailure({ code: 'VERIFICATION_ALREADY_APPROVED', params })).toEqual({
        field: 'form',
        key: 'verifyProducer.errors.alreadyApproved',
      });
    },
  );

  it.each([['kind'], ['entityType']])('entity mismatch: VALIDATION_FAILED on %s', (path) => {
    expect(
      producerSubmitFailure({ code: 'VALIDATION_FAILED', params: { issues: [{ path: [path], message: 'x' }] } }),
    ).toEqual({ field: 'form', key: 'verifyProducer.errors.notForAccount' });
  });

  it.each([[undefined], [{}], [{ issues: [] }], [{ issues: [{ path: ['note'], message: 'x' }] }]])(
    'VALIDATION_FAILED that names nothing this form knows (%j): the generic line, not the account-type one',
    (params) => {
      expect(producerSubmitFailure({ code: 'VALIDATION_FAILED', params })).toEqual({
        field: 'form',
        key: 'verifyProducer.errors.generic',
      });
    },
  );

  it('a field of this form wins over the account-type mismatch', () => {
    expect(
      producerSubmitFailure({
        code: 'VALIDATION_FAILED',
        params: { issues: [{ path: ['kind'] }, { path: ['taxIdNumber'] }] },
      }),
    ).toEqual({ field: 'taxId', key: 'verifyProducer.errors.taxId' });
  });

  it.each([
    ['taxIdNumber', 'taxId', 'verifyProducer.errors.taxId'],
    ['backKey', 'back', 'verifyProducer.errors.back'],
    ['documentKey', 'front', 'verifyProducer.errors.document'],
    ['documentUrl', 'url', 'verifyProducer.errors.url'],
  ])('VALIDATION_FAILED on %s goes under that field', (path, field, key) => {
    expect(
      producerSubmitFailure({ code: 'VALIDATION_FAILED', params: { issues: [{ path: [path], message: 'x' }] } }),
    ).toEqual({ field, key });
  });

  it('kind not allowed for this account', () => {
    expect(producerSubmitFailure({ code: 'VERIFICATION_KIND_NOT_ALLOWED' })).toEqual({
      field: 'form',
      key: 'verifyProducer.errors.notForAccount',
    });
  });

  it('already in review', () => {
    expect(producerSubmitFailure({ code: 'VERIFICATION_PENDING_EXISTS' })).toEqual({
      field: 'form',
      key: 'verifyProducer.errors.pending',
    });
  });

  it('a document the server could not match is asked for again', () => {
    expect(producerSubmitFailure({ code: 'VERIFICATION_DOCUMENT_MISMATCH' })).toEqual({
      field: 'front',
      key: 'verifyIdentity.errors.upload',
    });
  });

  it('anything else: the server message when there is one, else the generic line', () => {
    expect(producerSubmitFailure({ code: 'SOMETHING_NEW', message: 'Nope.' })).toEqual({
      field: 'form',
      text: 'Nope.',
    });
    expect(producerSubmitFailure({})).toEqual({ field: 'form', key: 'verifyProducer.errors.generic' });
    expect(producerSubmitFailure(null)).toEqual({ field: 'form', key: 'verifyProducer.errors.generic' });
  });
});

describe('producerSubmitSchemaFailure', () => {
  it('points at the field the schema names', () => {
    expect(producerSubmitSchemaFailure([{ path: ['backKey'], message: 'x' }])).toEqual({
      field: 'back',
      key: 'verifyProducer.errors.back',
    });
  });

  it('is the generic line otherwise, never the account-type one', () => {
    expect(producerSubmitSchemaFailure([{ path: ['note'], message: 'x' }])).toEqual({
      field: 'form',
      key: 'verifyProducer.errors.generic',
    });
  });
});

describe('hasPendingFor', () => {
  const rows = parseVerificationChecks([
    { id: 'a', kind: 'TAX_ID', status: 'PENDING', createdAt: '2026-12-02T00:00:00.000Z' },
    { id: 'b', kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED', createdAt: '2026-12-01T00:00:00.000Z' },
  ]);

  it('blocks the kinds that are in review, not the others', () => {
    expect(hasPendingFor(rows, ['TAX_ID'])).toBe(true);
    expect(hasPendingFor(rows, ['COMMERCIAL_REGISTRY'])).toBe(false);
    expect(hasPendingFor(rows, ['NATIONAL_ID', 'PASSPORT'])).toBe(false);
  });

  it('with no kind asked for (set-1 form), any request in review blocks', () => {
    expect(hasPendingFor(rows, [])).toBe(true);
    expect(hasPendingFor(rows.slice(1), [])).toBe(false);
  });
});

describe('the submit gate: one request in review per kind', () => {
  const passportPending = parseVerificationChecks([
    { id: 'p', kind: 'PASSPORT', status: 'PENDING', createdAt: '2026-12-02T00:00:00.000Z' },
  ]);
  const nationalIdPending = parseVerificationChecks([
    { id: 'n', kind: 'NATIONAL_ID', status: 'PENDING', createdAt: '2026-12-02T00:00:00.000Z' },
  ]);

  function gate(params: { kind?: string; legacy?: string }, entityType: 'COMPANY' | 'INDIVIDUAL') {
    const form = producerSubmitForm(params, entityType);
    if (form.mode !== 'form') throw new Error('expected a form');
    return submitGateKinds(form);
  }

  it('a pending passport never closes the national ID form (individual)', () => {
    expect(hasPendingFor(passportPending, gate({ kind: 'NATIONAL_ID' }, 'INDIVIDUAL'))).toBe(false);
    // An old link that still names the passport opens the national ID form, open too.
    expect(hasPendingFor(passportPending, gate({ kind: 'PASSPORT' }, 'INDIVIDUAL'))).toBe(false);
  });

  it("a pending passport never closes the representative's ID form (company)", () => {
    expect(hasPendingFor(passportPending, gate({ kind: 'REPRESENTATIVE_ID' }, 'COMPANY'))).toBe(false);
  });

  it('a pending national ID closes its own form, and only that one', () => {
    expect(hasPendingFor(nationalIdPending, gate({ kind: 'NATIONAL_ID' }, 'INDIVIDUAL'))).toBe(true);
    expect(hasPendingFor(nationalIdPending, gate({ kind: 'TAX_ID' }, 'COMPANY'))).toBe(false);
  });

  it('the set-1 picker: a pending ID document does not close it, a pending picker kind does', () => {
    expect(hasPendingFor(passportPending, gate({}, 'COMPANY'))).toBe(false);
    expect(hasPendingFor(nationalIdPending, gate({ legacy: '1' }, 'INDIVIDUAL'))).toBe(false);
    const registryPending = parseVerificationChecks([
      { id: 'c', kind: 'COMMERCIAL_REGISTRY', status: 'PENDING', createdAt: '2026-12-02T00:00:00.000Z' },
    ]);
    expect(hasPendingFor(registryPending, gate({ legacy: '1' }, 'COMPANY'))).toBe(true);
  });
});
