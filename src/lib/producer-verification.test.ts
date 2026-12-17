import {
  isSummaryRouteMissing,
  parseVerificationSummary,
  producerChecklist,
  producerEntityType,
  producerIdMethodOf,
  producerKindsFor,
  sentProducerEntityType,
  producerRequirements,
  producerVerificationRow,
  projectGoLiveNote,
  inRenewalWindow,
  renewalState,
  type ProducerVerificationSummary,
} from './producer-verification';
import { parseVerificationChecks } from './verification-checks';

const NOW = new Date('2026-12-13T09:00:00.000Z');

function summary(over: Partial<ProducerVerificationSummary> = {}): ProducerVerificationSummary {
  return { state: 'notSubmitted', approvedAt: null, expiresAt: null, missingKinds: [], unknownMissing: false, ...over };
}

function rows(...items: { kind: string; status: string; createdAt?: string; rejectionReason?: string }[]) {
  return parseVerificationChecks(
    items.map((item, index) => ({
      id: `v${index}`,
      createdAt: `2026-12-0${index + 1}T10:00:00.000Z`,
      rejectionReason: null,
      ...item,
    })),
  );
}

describe('producerEntityType', () => {
  it('trusts the server field', () => {
    expect(producerEntityType({ companyType: 'studio', entityType: 'INDIVIDUAL' })).toBe('INDIVIDUAL');
  });

  it.each([
    ['studio', 'COMPANY'],
    ['brand', 'COMPANY'],
    ['agency', 'COMPANY'],
    ['freelance', 'INDIVIDUAL'],
  ] as const)('derives %s → %s on a server without the field', (companyType, expected) => {
    expect(producerEntityType({ companyType })).toBe(expected);
  });

  it('derives it when the field is a value this build does not know', () => {
    expect(producerEntityType({ companyType: 'freelance', entityType: 'PARTNERSHIP' })).toBe('INDIVIDUAL');
  });
});

describe('sentProducerEntityType', () => {
  it('is the server field, or null when the server did not send one it knows', () => {
    expect(sentProducerEntityType({ entityType: 'INDIVIDUAL' })).toBe('INDIVIDUAL');
    expect(sentProducerEntityType({ entityType: 'PARTNERSHIP' })).toBeNull();
    expect(sentProducerEntityType({ entityType: null })).toBeNull();
    expect(sentProducerEntityType({})).toBeNull();
  });
});

describe('producerKindsFor', () => {
  it('a company: its own documents and the retired kinds, never a personal ID', () => {
    expect(producerKindsFor('COMPANY')).toEqual([
      'REPRESENTATIVE_ID',
      'COMMERCIAL_REGISTRY',
      'TAX_ID',
      'BUSINESS_LICENSE',
      'AGENCY_CREDENTIALS',
      'FILM_SYNDICATE',
      'PORTFOLIO_URL',
      'REFERENCE',
    ]);
  });

  it('an individual: the national ID and the retired kinds, never a passport or a company document', () => {
    expect(producerKindsFor('INDIVIDUAL')).toEqual([
      'NATIONAL_ID',
      'FILM_SYNDICATE',
      'PORTFOLIO_URL',
      'REFERENCE',
    ]);
  });
});

describe('producerRequirements', () => {
  it('company: only the representative\'s national ID is required; every other document is optional', () => {
    const reqs = producerRequirements('COMPANY');
    expect(reqs.filter((r) => r.required).map((r) => r.kinds)).toEqual([['REPRESENTATIVE_ID']]);
    expect(reqs.filter((r) => !r.required).map((r) => r.kinds)).toEqual([
      ['COMMERCIAL_REGISTRY'],
      ['TAX_ID'],
      ['BUSINESS_LICENSE'],
      ['AGENCY_CREDENTIALS'],
    ]);
  });

  it('individual: one need, the national ID', () => {
    expect(producerRequirements('INDIVIDUAL')).toEqual([{ id: 'IDENTITY', kinds: ['NATIONAL_ID'], required: true }]);
  });
});

describe('parseVerificationSummary', () => {
  it('reads the documented shape', () => {
    expect(
      parseVerificationSummary({
        state: 'APPROVED',
        approvedAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2027-01-01T00:00:00.000Z',
        missingKinds: [],
      }),
    ).toEqual({
      state: 'approved',
      approvedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2027-01-01T00:00:00.000Z',
      missingKinds: [],
      unknownMissing: false,
    });
  });

  it.each([
    ['NOT_SUBMITTED', 'notSubmitted'],
    ['PENDING', 'inReview'],
    ['REJECTED', 'rejected'],
    ['EXPIRED', 'expired'],
    ['SUSPENDED', 'unknown'],
    [undefined, 'unknown'],
    [7, 'unknown'],
  ])('state %j reads as %s', (state, expected) => {
    expect(parseVerificationSummary({ state })?.state).toBe(expected);
  });

  it('keeps the kinds it knows and flags the ones it does not', () => {
    const parsed = parseVerificationSummary({
      state: 'NOT_SUBMITTED',
      missingKinds: ['TAX_ID', 'NOTARY_DEED', 5, 'TAX_ID'],
    });
    expect(parsed?.missingKinds).toEqual(['TAX_ID']);
    expect(parsed?.unknownMissing).toBe(true);
  });

  it('drops unreadable dates and a missingKinds that is not a list', () => {
    expect(parseVerificationSummary({ state: 'APPROVED', expiresAt: 'soon', missingKinds: 'TAX_ID' })).toEqual({
      state: 'approved',
      approvedAt: null,
      expiresAt: null,
      missingKinds: [],
      unknownMissing: false,
    });
  });

  it.each([[null], [undefined], ['APPROVED'], [[]]])('answers null for %j', (payload) => {
    expect(parseVerificationSummary(payload)).toBeNull();
  });
});

describe('isSummaryRouteMissing', () => {
  it('only a 404 means an old server', () => {
    expect(isSummaryRouteMissing(404)).toBe(true);
    expect(isSummaryRouteMissing(500)).toBe(false);
    expect(isSummaryRouteMissing(403)).toBe(false);
  });
});

describe('inRenewalWindow', () => {
  it('opens 30 days before the approval expires', () => {
    expect(inRenewalWindow(summary({ state: 'approved', expiresAt: '2027-01-12T09:00:00.000Z' }), NOW)).toBe(true);
    expect(inRenewalWindow(summary({ state: 'approved', expiresAt: '2027-01-13T09:00:01.000Z' }), NOW)).toBe(false);
  });

  it('is closed for any state but approved, and without a date', () => {
    expect(inRenewalWindow(summary({ state: 'expired', expiresAt: '2026-12-01T00:00:00.000Z' }), NOW)).toBe(false);
    expect(inRenewalWindow(summary({ state: 'approved' }), NOW)).toBe(false);
    expect(inRenewalWindow(null, NOW)).toBe(false);
  });
});

describe('renewalState', () => {
  const soon = { state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z' } as const;

  it('is due only while the server still names something to renew', () => {
    expect(renewalState(summary({ ...soon, missingKinds: ['TAX_ID'] }), [], NOW)).toBe('due');
  });

  it('is in review once the renewals are filed and waiting', () => {
    const filed = rows({ kind: 'TAX_ID', status: 'APPROVED' }, { kind: 'TAX_ID', status: 'PENDING' });
    expect(renewalState(summary(soon), filed, NOW)).toBe('inReview');
  });

  it('says nothing in the window with nothing named and nothing waiting', () => {
    expect(renewalState(summary(soon), rows({ kind: 'TAX_ID', status: 'APPROVED' }), NOW)).toBe('none');
  });

  it('a passport named alone is never due (no producer can file one), by default or per account', () => {
    expect(renewalState(summary({ ...soon, missingKinds: ['PASSPORT'] }), [], NOW)).toBe('none');
    expect(renewalState(summary({ ...soon, missingKinds: ['TAX_ID'] }), [], NOW, producerKindsFor('INDIVIDUAL'))).toBe(
      'none',
    );
  });

  it('says nothing outside the window', () => {
    const later = summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z', missingKinds: ['TAX_ID'] });
    expect(renewalState(later, rows({ kind: 'TAX_ID', status: 'PENDING' }), NOW)).toBe('none');
    expect(renewalState(null, [], NOW)).toBe('none');
  });
});

describe('producerChecklist', () => {
  it('company with nothing filed: the national ID required to add, four optional to add', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ missingKinds: ['REPRESENTATIVE_ID'] }),
      rows: [],
      now: NOW,
    });
    expect(list.state).toBe('notSubmitted');
    expect(list.required.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['REPRESENTATIVE_ID', 'notSubmitted', 'add'],
    ]);
    expect(list.optional.map((i) => [i.id, i.action?.type])).toEqual([
      ['COMMERCIAL_REGISTRY', 'add'],
      ['TAX_ID', 'add'],
      ['BUSINESS_LICENSE', 'add'],
      ['AGENCY_CREDENTIALS', 'add'],
    ]);
    expect(list.earlier).toEqual([]);
  });

  it('company on a server that still names registry and tax ID: those show as required too', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ missingKinds: ['COMMERCIAL_REGISTRY', 'TAX_ID', 'REPRESENTATIVE_ID'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.map((i) => i.id)).toEqual(['REPRESENTATIVE_ID', 'COMMERCIAL_REGISTRY', 'TAX_ID']);
    expect(list.optional.map((i) => i.id)).toEqual(['BUSINESS_LICENSE', 'AGENCY_CREDENTIALS']);
  });

  it('shows each document in its own state: waiting, rejected with resubmit, approved', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'rejected', missingKinds: ['TAX_ID'] }),
      rows: rows(
        { kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'REJECTED', rejectionReason: 'Blurry scan' },
        { kind: 'REPRESENTATIVE_ID', status: 'PENDING' },
      ),
      now: NOW,
    });
    const byId = Object.fromEntries([...list.required, ...list.optional].map((i) => [i.id, i]));
    expect(byId.COMMERCIAL_REGISTRY.state).toBe('approved');
    expect(byId.COMMERCIAL_REGISTRY.action).toBeNull();
    expect(byId.TAX_ID.state).toBe('rejected');
    expect(byId.TAX_ID.row?.rejectionReason).toBe('Blurry scan');
    expect(byId.TAX_ID.action).toEqual({ type: 'resubmit', kinds: ['TAX_ID'] });
    expect(byId.REPRESENTATIVE_ID.state).toBe('inReview');
    expect(byId.REPRESENTATIVE_ID.action).toBeNull();
  });

  it('the newest row of a kind decides', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'inReview' }),
      rows: rows({ kind: 'TAX_ID', status: 'REJECTED' }, { kind: 'TAX_ID', status: 'PENDING' }),
      now: NOW,
    });
    expect(list.optional.find((i) => i.id === 'TAX_ID')?.state).toBe('inReview');
  });

  it('individual: one row for the national ID, never a passport', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ missingKinds: ['NATIONAL_ID'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.action])).toEqual([
      ['IDENTITY', { type: 'add', kinds: ['NATIONAL_ID'] }],
    ]);
    expect(list.optional).toEqual([]);
  });

  it('individual on an older server naming "national ID or passport": the national ID only', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ missingKinds: ['NATIONAL_ID', 'PASSPORT'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.action])).toEqual([
      ['IDENTITY', { type: 'add', kinds: ['NATIONAL_ID'] }],
    ]);
    expect(list.optional).toEqual([]);
  });

  it('a named kind the account cannot file is reported; with something to do, no support line', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ missingKinds: ['NATIONAL_ID', 'PASSPORT'] }),
      rows: [],
      now: NOW,
    });
    expect([list.unfileableMissing, list.contactSupport]).toEqual([true, false]);
  });

  it('only an unfileable kind named, nothing to act on, not approved or in review: contact support', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'rejected', missingKinds: ['PASSPORT'] }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'PENDING' }),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action])).toEqual([['IDENTITY', 'inReview', null]]);
    expect([list.unfileableMissing, list.contactSupport]).toEqual([true, true]);
  });

  it.each([['approved'], ['inReview']] as const)('%s: never the support line', (state) => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state, expiresAt: '2027-06-01T00:00:00.000Z', missingKinds: ['PASSPORT'] }),
      rows: rows({ kind: 'NATIONAL_ID', status: state === 'approved' ? 'APPROVED' : 'PENDING' }),
      now: NOW,
    });
    expect([list.unfileableMissing, list.contactSupport]).toEqual([true, false]);
  });

  it('nothing unfileable named: neither flag', () => {
    const list = producerChecklist({ entityType: 'COMPANY', summary: summary({ missingKinds: ['TAX_ID'] }), rows: [], now: NOW });
    expect([list.unfileableMissing, list.contactSupport]).toEqual([false, false]);
  });

  it('renewal window: a named passport alone is not "due"', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z', missingKinds: ['PASSPORT'] }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.renewal).toBe('none');
    expect(list.required.map((i) => [i.state, i.action])).toEqual([['approved', null]]);
  });

  it('approved on an old passport: the server status stands, with the national ID hint', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows({ kind: 'PASSPORT', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action, i.hint])).toEqual([
      ['IDENTITY', 'approved', null, 'nationalIdOnRenewal'],
    ]);
    expect(list.earlier.map((r) => r.kind)).toEqual(['PASSPORT']);
  });

  it('no hint once a national ID is approved, or when the account is not approved', () => {
    const both = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows({ kind: 'PASSPORT', status: 'APPROVED' }, { kind: 'NATIONAL_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(both.required[0].hint).toBeNull();
    const pending = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'notSubmitted', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'PASSPORT', status: 'APPROVED' }),
      now: NOW,
    });
    expect(pending.required[0].hint).toBeNull();
  });

  it('individual: a passport filed earlier is listed as an earlier check and does not meet the need', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'inReview', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'PASSPORT', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.row, i.action])).toEqual([
      ['IDENTITY', 'notSubmitted', null, { type: 'add', kinds: ['NATIONAL_ID'] }],
    ]);
    expect(list.earlier.map((r) => [r.kind, r.state])).toEqual([['PASSPORT', 'approved']]);
  });

  it('individual resubmit opens on the national ID', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'rejected', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'REJECTED' }),
      now: NOW,
    });
    expect(list.required[0].action).toEqual({ type: 'resubmit', kinds: ['NATIONAL_ID'] });
  });

  it('approved outside the renewal window: nothing to do', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.renewal).toBe('none');
    expect(list.required[0].state).toBe('approved');
    expect(list.required[0].action).toBeNull();
  });

  it('renewal window: the kinds the server names can be renewed, the rest not', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({
        state: 'approved',
        expiresAt: '2026-12-20T09:00:00.000Z',
        missingKinds: ['COMMERCIAL_REGISTRY', 'TAX_ID'],
      }),
      rows: rows(
        { kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'APPROVED' },
        { kind: 'REPRESENTATIVE_ID', status: 'APPROVED' },
      ),
      now: NOW,
    });
    expect(list.renewal).toBe('due');
    expect(list.required.map((i) => [i.id, i.state, i.action?.type ?? null])).toEqual([
      ['REPRESENTATIVE_ID', 'approved', null],
      ['COMMERCIAL_REGISTRY', 'approved', 'renew'],
      ['TAX_ID', 'approved', 'renew'],
    ]);
  });

  it('a renewal already sent is in review, with nothing more to do', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z', missingKinds: [] }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }, { kind: 'NATIONAL_ID', status: 'PENDING' }),
      now: NOW,
    });
    expect(list.required[0].state).toBe('inReview');
    expect(list.required[0].action).toBeNull();
    // Nothing left to prompt for: the calmer "in review" note, not "Time to renew".
    expect(list.renewal).toBe('inReview');
  });

  it('a row in a status this build cannot read, of a kind the server still asks for, can be added', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'notSubmitted', missingKinds: ['TAX_ID'] }),
      rows: rows({ kind: 'TAX_ID', status: 'ON_HOLD' }),
      now: NOW,
    });
    expect(list.required.find((i) => i.id === 'TAX_ID')).toMatchObject({
      state: 'unknown',
      action: { type: 'add', kinds: ['TAX_ID'] },
    });
  });

  it('individual: an approved national ID stands; a later passport is only an earlier check', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }, { kind: 'PASSPORT', status: 'REJECTED' }),
      now: NOW,
    });
    expect(list.required[0]).toMatchObject({ state: 'approved', action: null });
    expect(list.required[0].row?.kind).toBe('NATIONAL_ID');
    expect(list.earlier.map((r) => r.kind)).toEqual(['PASSPORT']);
  });

  it('individual: the newest national ID decides while the server still names the need', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'rejected', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }, { kind: 'NATIONAL_ID', status: 'REJECTED' }),
      now: NOW,
    });
    expect(list.required[0]).toMatchObject({ state: 'rejected', action: { type: 'resubmit' } });
  });

  it('approved with no row, named in the renewal window: "Renew", not "Add"', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z', missingKinds: ['TAX_ID'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action?.type ?? null])).toEqual([
      ['REPRESENTATIVE_ID', 'approved', null],
      ['TAX_ID', 'approved', 'renew'],
    ]);
    // Optional and not named: never needed for that approval, so it can be added.
    expect(list.optional.find((i) => i.id === 'COMMERCIAL_REGISTRY')).toMatchObject({
      state: 'notSubmitted',
      action: { type: 'add' },
    });
  });

  it('approved with no row, named outside the renewal window: a new need, "Add"', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z', missingKinds: ['TAX_ID'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.find((i) => i.id === 'TAX_ID')).toMatchObject({
      state: 'notSubmitted',
      action: { type: 'add' },
    });
  });

  it('expired: approved documents read as expired and can be renewed', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({
        state: 'expired',
        expiresAt: '2026-12-01T00:00:00.000Z',
        missingKinds: ['COMMERCIAL_REGISTRY', 'TAX_ID', 'REPRESENTATIVE_ID'],
      }),
      rows: rows(
        { kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'EXPIRED' },
        { kind: 'BUSINESS_LICENSE', status: 'APPROVED' },
      ),
      now: NOW,
    });
    expect(list.state).toBe('expired');
    expect(list.required.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['REPRESENTATIVE_ID', 'notSubmitted', 'add'],
      ['COMMERCIAL_REGISTRY', 'expired', 'renew'],
      ['TAX_ID', 'expired', 'renew'],
    ]);
    // An approved optional document lapsed with the account: it can be renewed too.
    expect(list.optional.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['BUSINESS_LICENSE', 'expired', 'renew'],
      ['AGENCY_CREDENTIALS', 'notSubmitted', 'add'],
    ]);
  });

  it('expired with no missingKinds still offers renewal of what is required', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'expired' }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.required[0]).toMatchObject({ state: 'expired', action: { type: 'renew', kinds: ['NATIONAL_ID'] } });
  });

  it('expired with no missingKinds: approved optional documents (registry, tax card) are renewed, never left "Approved"', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'expired', expiresAt: '2026-12-01T00:00:00.000Z' }),
      rows: rows(
        { kind: 'REPRESENTATIVE_ID', status: 'APPROVED' },
        { kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'APPROVED' },
      ),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['REPRESENTATIVE_ID', 'expired', 'renew'],
    ]);
    expect(list.optional.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['COMMERCIAL_REGISTRY', 'expired', 'renew'],
      ['TAX_ID', 'expired', 'renew'],
      ['BUSINESS_LICENSE', 'notSubmitted', 'add'],
      ['AGENCY_CREDENTIALS', 'notSubmitted', 'add'],
    ]);
  });

  it('approved with no row on record (approved by an admin): shown approved, not "Add"', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: [],
      now: NOW,
    });
    expect(list.required.every((i) => i.state === 'approved' && i.action === null)).toBe(true);
    // Optional documents were never needed for that approval.
    expect(list.optional.every((i) => i.state === 'notSubmitted' && i.action?.type === 'add')).toBe(true);
  });

  it('old rows of retired kinds stay listed, but are not offered again', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'notSubmitted', missingKinds: ['COMMERCIAL_REGISTRY', 'TAX_ID', 'REPRESENTATIVE_ID'] }),
      rows: rows({ kind: 'PORTFOLIO_URL', status: 'APPROVED' }, { kind: 'FILM_SYNDICATE', status: 'REJECTED' }),
      now: NOW,
    });
    expect(list.earlier.map((r) => r.kind)).toEqual(['FILM_SYNDICATE', 'PORTFOLIO_URL']);
    expect(list.required.map((i) => i.id)).toEqual(['REPRESENTATIVE_ID', 'COMMERCIAL_REGISTRY', 'TAX_ID']);
  });

  it('a kind the summary names that is not on the list is shown as required, never hidden', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ missingKinds: ['COMMERCIAL_REGISTRY', 'FILM_SYNDICATE'] }),
      rows: [],
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.action])).toEqual([
      ['REPRESENTATIVE_ID', { type: 'add', kinds: ['REPRESENTATIVE_ID'] }],
      ['COMMERCIAL_REGISTRY', { type: 'add', kinds: ['COMMERCIAL_REGISTRY'] }],
      ['FILM_SYNDICATE', { type: 'add', kinds: ['FILM_SYNDICATE'] }],
    ]);
  });

  it('rows with a kind or status this build cannot read are kept, with no action', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'inReview', missingKinds: [], unknownMissing: true }),
      rows: rows({ kind: 'NOTARY_DEED', status: 'PENDING' }, { kind: 'TAX_ID', status: 'ON_HOLD' }),
      now: NOW,
    });
    expect(list.earlier.map((r) => r.kind)).toEqual([null]);
    expect(list.optional.find((i) => i.id === 'TAX_ID')).toMatchObject({ state: 'unknown', action: null });
    expect(list.updateNeeded).toBe(true);
  });

  it('an unknown overall state offers what is plainly missing and nothing else', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'unknown' }),
      rows: rows({ kind: 'NATIONAL_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.state).toBe('unknown');
    expect(list.required[0]).toMatchObject({ state: 'approved', action: null });
  });
});

describe('producerChecklist against the confirmed backend rules', () => {
  // ecc-backend #34: `missingKinds` names one kind at most, in every state;
  // one request in review per kind; a rejected optional document never makes
  // the account REJECTED.

  it('EXPIRED company approved under the old rule (no representative ID): one Required need, to add', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'expired', expiresAt: '2026-12-01T00:00:00.000Z', missingKinds: ['REPRESENTATIVE_ID'] }),
      rows: rows(
        { kind: 'COMMERCIAL_REGISTRY', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'APPROVED' },
      ),
      now: NOW,
    });
    expect(list.state).toBe('expired');
    expect(list.required.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['REPRESENTATIVE_ID', 'notSubmitted', 'add'],
    ]);
    // The old documents lapse with the account; renewing them is optional.
    expect(list.optional.filter((i) => i.action?.type === 'renew').map((i) => i.id)).toEqual([
      'COMMERCIAL_REGISTRY',
      'TAX_ID',
    ]);
    expect(list.contactSupport).toBe(false);
    expect(list.unfileableMissing).toBe(false);
  });

  it('EXPIRED company with an approved representative ID: renew it', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'expired', expiresAt: '2026-12-01T00:00:00.000Z', missingKinds: ['REPRESENTATIVE_ID'] }),
      rows: rows({ kind: 'REPRESENTATIVE_ID', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action?.type])).toEqual([
      ['REPRESENTATIVE_ID', 'expired', 'renew'],
    ]);
  });

  it('EXPIRED individual approved on a passport: the national ID is the one need, the passport is history', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'expired', expiresAt: '2026-12-01T00:00:00.000Z', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'PASSPORT', status: 'APPROVED' }),
      now: NOW,
    });
    expect(list.required.map((i) => [i.id, i.state, i.action?.type, i.hint])).toEqual([
      ['IDENTITY', 'notSubmitted', 'add', null],
    ]);
    expect(list.optional).toEqual([]);
    expect(list.earlier.map((r) => r.kind)).toEqual(['PASSPORT']);
    expect(list.contactSupport).toBe(false);
  });

  it('a pending passport leaves the national ID need open to file', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'notSubmitted', missingKinds: ['NATIONAL_ID'] }),
      rows: rows({ kind: 'PASSPORT', status: 'PENDING' }),
      now: NOW,
    });
    expect(list.required[0]).toMatchObject({ state: 'notSubmitted', action: { type: 'add', kinds: ['NATIONAL_ID'] } });
  });

  it('a pending optional document leaves the representative ID need open to file', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'inReview', missingKinds: ['REPRESENTATIVE_ID'] }),
      rows: rows({ kind: 'TAX_ID', status: 'PENDING' }),
      now: NOW,
    });
    expect(list.required[0]).toMatchObject({ state: 'notSubmitted', action: { type: 'add' } });
    expect(list.optional.find((i) => i.id === 'TAX_ID')).toMatchObject({ state: 'inReview', action: null });
  });

  it('a rejected passport does not show an approved individual as rejected or ask for anything', () => {
    const list = producerChecklist({
      entityType: 'INDIVIDUAL',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows(
        { kind: 'NATIONAL_ID', status: 'APPROVED' },
        { kind: 'PASSPORT', status: 'REJECTED', rejectionReason: 'Expired passport' },
      ),
      now: NOW,
    });
    expect(list.state).toBe('approved');
    expect(list.required).toEqual([
      expect.objectContaining({ id: 'IDENTITY', state: 'approved', action: null, hint: null }),
    ]);
    // History only: no action is attached to earlier rows.
    expect(list.earlier.map((r) => [r.kind, r.state])).toEqual([['PASSPORT', 'rejected']]);
  });

  it('a rejected optional document keeps the account approved; only that document offers to resend', () => {
    const list = producerChecklist({
      entityType: 'COMPANY',
      summary: summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }),
      rows: rows(
        { kind: 'REPRESENTATIVE_ID', status: 'APPROVED' },
        { kind: 'TAX_ID', status: 'REJECTED', rejectionReason: 'Wrong number' },
      ),
      now: NOW,
    });
    expect(list.state).toBe('approved');
    expect(list.required).toEqual([
      expect.objectContaining({ id: 'REPRESENTATIVE_ID', state: 'approved', action: null }),
    ]);
    expect(list.optional.find((i) => i.id === 'TAX_ID')).toMatchObject({ state: 'rejected', required: false });
  });
});

describe('producerVerificationRow (Me)', () => {
  const fallback = { state: 'notSubmitted', rejectionReason: null } as const;

  it('old server: what the check rows say, with the set-1 hints', () => {
    expect(producerVerificationRow(null, { state: 'rejected', rejectionReason: 'Blurry' }, NOW)).toEqual({
      state: 'rejected',
      valueKey: 'verification.status.states.rejected',
      hint: { text: 'Blurry' },
      tone: 'danger',
    });
    expect(producerVerificationRow(null, fallback, NOW).hint).toEqual({ key: 'verification.verifyHint' });
  });

  it('not submitted: says the first project waits for it', () => {
    expect(producerVerificationRow(summary(), fallback, NOW)).toEqual({
      state: 'notSubmitted',
      valueKey: 'verification.status.states.notSubmitted',
      hint: { key: 'verification.row.notSubmitted' },
      tone: 'accent',
    });
  });

  it('in review', () => {
    expect(producerVerificationRow(summary({ state: 'inReview' }), fallback, NOW).hint).toEqual({
      key: 'verification.pending',
    });
  });

  it('approved: until when', () => {
    expect(
      producerVerificationRow(summary({ state: 'approved', expiresAt: '2027-06-01T00:00:00.000Z' }), fallback, NOW),
    ).toEqual({
      state: 'approved',
      valueKey: 'verification.status.states.approved',
      hint: { key: 'verification.row.approvedUntil', date: '2027-06-01T00:00:00.000Z' },
      tone: 'primary',
    });
  });

  it('approved, about to expire, something still to renew: "Expires soon"', () => {
    const due = summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z', missingKinds: ['TAX_ID'] });
    expect(producerVerificationRow(due, fallback, NOW)).toEqual({
      state: 'approved',
      valueKey: 'verification.row.expiresSoonValue',
      hint: { key: 'verification.row.expiresSoon', date: '2026-12-20T09:00:00.000Z' },
      tone: 'accent',
    });
  });

  it('approved, about to expire, renewals filed and waiting: approved, under review', () => {
    const filed = summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z' });
    const waiting = rows({ kind: 'TAX_ID', status: 'APPROVED' }, { kind: 'TAX_ID', status: 'PENDING' });
    expect(producerVerificationRow(filed, fallback, NOW, waiting)).toEqual({
      state: 'approved',
      valueKey: 'verification.status.states.approved',
      hint: { key: 'verification.pending' },
      tone: 'primary',
    });
  });

  it('approved, about to expire, nothing named and nothing waiting: until when', () => {
    const quiet = summary({ state: 'approved', expiresAt: '2026-12-20T09:00:00.000Z' });
    expect(producerVerificationRow(quiet, fallback, NOW).hint).toEqual({
      key: 'verification.row.approvedUntil',
      date: '2026-12-20T09:00:00.000Z',
    });
  });

  it('rejected: the reviewer reason from the rejected required document', () => {
    const rejected = summary({ state: 'rejected', missingKinds: ['NATIONAL_ID'] });
    const checks = rows({ kind: 'NATIONAL_ID', status: 'REJECTED', rejectionReason: 'Blurry' });
    const row = producerVerificationRow(rejected, { state: 'rejected', rejectionReason: 'Blurry' }, NOW, checks);
    expect(row.hint).toEqual({ text: 'Blurry' });
    expect(row.tone).toBe('danger');
    expect(producerVerificationRow(rejected, fallback, NOW).hint).toEqual({
      key: 'verification.row.rejected',
    });
  });

  it("rejected: a newer rejected passport or optional document never lends its reason", () => {
    const rejected = summary({ state: 'rejected', missingKinds: ['REPRESENTATIVE_ID'] });
    const checks = rows(
      { kind: 'REPRESENTATIVE_ID', status: 'REJECTED', rejectionReason: 'Back side missing' },
      { kind: 'TAX_ID', status: 'REJECTED', rejectionReason: 'Wrong number' },
      { kind: 'PASSPORT', status: 'REJECTED', rejectionReason: 'Expired passport' },
    );
    // verificationSummary(rows) reads the newest row: the passport.
    const latest = { state: 'rejected', rejectionReason: 'Expired passport' } as const;
    expect(producerVerificationRow(rejected, latest, NOW, checks).hint).toEqual({ text: 'Back side missing' });
    // Only optional or retired documents rejected: no reason that isn't the account's.
    expect(producerVerificationRow(rejected, latest, NOW, checks.slice(0, 2)).hint).toEqual({
      key: 'verification.row.rejected',
    });
  });

  it('a rejected passport or optional document does not change an approved or in-review row', () => {
    const checks = rows(
      { kind: 'NATIONAL_ID', status: 'APPROVED' },
      { kind: 'PASSPORT', status: 'REJECTED', rejectionReason: 'Expired passport' },
    );
    const latest = { state: 'rejected', rejectionReason: 'Expired passport' } as const;
    const approved = producerVerificationRow(summary({ state: 'approved' }), latest, NOW, checks);
    expect(approved).toMatchObject({ state: 'approved', tone: 'primary' });
    const reviewing = producerVerificationRow(summary({ state: 'inReview' }), latest, NOW, checks);
    expect(reviewing).toMatchObject({ state: 'inReview', hint: { key: 'verification.pending' } });
  });

  it('expired', () => {
    expect(producerVerificationRow(summary({ state: 'expired' }), { state: 'approved', rejectionReason: null }, NOW)).toEqual({
      state: 'expired',
      valueKey: 'verification.status.states.expired',
      hint: { key: 'verification.row.expired' },
      tone: 'accent',
    });
  });

  it('a state this build cannot read: no hint', () => {
    expect(producerVerificationRow(summary({ state: 'unknown' }), fallback, NOW).hint).toBeNull();
  });
});

describe('projectGoLiveNote', () => {
  it.each([
    ['notSubmitted', 'verify'],
    ['inReview', 'inReview'],
    ['rejected', 'rejected'],
    ['expired', 'expired'],
    ['approved', null],
    ['unknown', null],
  ] as const)('%s → %s', (state, note) => {
    expect(projectGoLiveNote(summary({ state }))).toBe(note);
  });

  it('says nothing on an old server (the set-1 banner covers it)', () => {
    expect(projectGoLiveNote(null)).toBeNull();
  });
});

describe('producerIdMethodOf', () => {
  const live = { enabled: true, environment: 'live', producerIdMethod: 'DIDIT' };

  it('is DIDIT only when the config says so and this build can run it', () => {
    expect(producerIdMethodOf(live, { nativeAvailable: true })).toBe('DIDIT');
    expect(producerIdMethodOf(live, { nativeAvailable: false })).toBe('UPLOAD');
    expect(producerIdMethodOf({ ...live, enabled: false }, { nativeAvailable: true })).toBe('UPLOAD');
  });

  it.each([
    [{ enabled: true, environment: 'live' }],
    [{ enabled: true, environment: 'live', producerIdMethod: 'UPLOAD' }],
    [{ enabled: true, environment: 'live', producerIdMethod: 'FACE_SCAN' }],
    [null],
    [undefined],
    ['DIDIT'],
  ])('defaults to UPLOAD for %j', (config) => {
    expect(producerIdMethodOf(config, { nativeAvailable: true })).toBe('UPLOAD');
  });
});
