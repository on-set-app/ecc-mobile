import type { TalentPublicView } from '../shared/dto/talent';

import { availabilityDraft, checkAvailability, takesAvailableFrom, toggleGovernorate } from './availability-form';

// 10:00 in Cairo on 21 Dec 2026.
const NOW = new Date('2026-12-21T08:00:00Z');

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

type Source = Parameters<typeof availabilityDraft>[0];

function source(over: Partial<TalentPublicView> = {}): Source {
  return {
    availabilityStatus: 'OPEN',
    availableFrom: null,
    busyUntil: null,
    travelReadiness: null,
    travelGovernorates: [],
    ...over,
  } as Source;
}

describe('availabilityDraft', () => {
  test('new values as stored', () => {
    expect(
      availabilityDraft(
        source({
          availabilityStatus: 'LIMITED',
          availableFrom: '2027-01-10',
          travelReadiness: 'SELECTED_GOVERNORATES',
          travelGovernorates: ['Giza', 'Cairo'],
        }),
        NOW,
      ),
    ).toEqual({
      status: 'LIMITED',
      availableFrom: '2027-01-10',
      travel: 'SELECTED_GOVERNORATES',
      governorates: ['Cairo', 'Giza'],
    });
  });

  test('old values open as their new reading', () => {
    expect(
      availabilityDraft(source({ availabilityStatus: 'BUSY', busyUntil: '2027-01-09', travelReadiness: 'INTERNATIONAL' }), NOW),
    ).toEqual({ status: 'NOT_AVAILABLE', availableFrom: '2027-01-10', travel: 'ALL_EGYPT', governorates: [] });
    expect(availabilityDraft(source({ availabilityStatus: 'NOT_LOOKING' }), NOW)).toMatchObject({
      status: 'NOT_AVAILABLE',
      availableFrom: null,
    });
  });

  test('a server without the status starts at OPEN', () => {
    expect(availabilityDraft({ travelReadiness: null } as Source, NOW)).toEqual({
      status: 'OPEN',
      availableFrom: null,
      travel: null,
      governorates: [],
    });
  });
});

describe('helpers', () => {
  test('the day applies to LIMITED and NOT_AVAILABLE', () => {
    expect(takesAvailableFrom('OPEN')).toBe(false);
    expect(takesAvailableFrom('LIMITED')).toBe(true);
    expect(takesAvailableFrom('NOT_AVAILABLE')).toBe(true);
  });

  test('toggling governorates keeps the list order', () => {
    expect(toggleGovernorate(['Giza'], 'Cairo')).toEqual(['Cairo', 'Giza']);
    expect(toggleGovernorate(['Cairo', 'Giza'], 'Cairo')).toEqual(['Giza']);
  });
});

describe('checkAvailability: a server that knows the B3a lists', () => {
  test('LIMITED from a day, with selected governorates', () => {
    expect(
      checkAvailability(
        { status: 'LIMITED', availableFrom: '2027-01-10', travel: 'SELECTED_GOVERNORATES', governorates: ['Cairo'] },
        true,
        NOW,
      ),
    ).toEqual({
      ok: true,
      patch: {
        availabilityStatus: 'LIMITED',
        availableFrom: '2027-01-10',
        travelReadiness: 'SELECTED_GOVERNORATES',
        travelGovernorates: ['Cairo'],
      },
    });
  });

  test('OPEN drops the day; other travel answers clear the governorates', () => {
    expect(
      checkAvailability({ status: 'OPEN', availableFrom: '2027-01-10', travel: 'ALL_EGYPT', governorates: [] }, true, NOW),
    ).toEqual({
      ok: true,
      patch: { availabilityStatus: 'OPEN', travelReadiness: 'ALL_EGYPT', travelGovernorates: [] },
    });
  });

  test('no travel answer leaves travel alone', () => {
    expect(
      checkAvailability({ status: 'NOT_AVAILABLE', availableFrom: null, travel: null, governorates: [] }, true, NOW),
    ).toEqual({ ok: true, patch: { availabilityStatus: 'NOT_AVAILABLE' } });
  });

  test('the day: tomorrow to 366 days ahead', () => {
    const draft = { status: 'NOT_AVAILABLE' as const, travel: null, governorates: [] };
    expect(checkAvailability({ ...draft, availableFrom: '2026-12-21' }, true, NOW)).toEqual({
      ok: false,
      errors: { availableFrom: 'window' },
    });
    expect(checkAvailability({ ...draft, availableFrom: '2026-12-22' }, true, NOW)).toMatchObject({ ok: true });
    expect(checkAvailability({ ...draft, availableFrom: '2027-12-22' }, true, NOW)).toMatchObject({ ok: true });
    expect(checkAvailability({ ...draft, availableFrom: '2027-12-23' }, true, NOW)).toMatchObject({ ok: false });
  });

  test('SELECTED_GOVERNORATES needs one', () => {
    expect(
      checkAvailability(
        { status: 'OPEN', availableFrom: null, travel: 'SELECTED_GOVERNORATES', governorates: [] },
        true,
        NOW,
      ),
    ).toEqual({ ok: false, errors: { governorates: 'empty' } });
  });
});

describe('checkAvailability: a server before B3a', () => {
  test('NOT_AVAILABLE from a day goes as BUSY until the day before', () => {
    expect(
      checkAvailability(
        { status: 'NOT_AVAILABLE', availableFrom: '2027-01-10', travel: 'OWN_GOVERNORATE', governorates: [] },
        false,
        NOW,
      ),
    ).toEqual({
      ok: true,
      patch: { availabilityStatus: 'BUSY', busyUntil: '2027-01-09', travelReadiness: 'OWN_GOVERNORATE' },
    });
  });

  test('NOT_AVAILABLE with no day goes as NOT_LOOKING; OPEN as OPEN', () => {
    expect(
      checkAvailability({ status: 'NOT_AVAILABLE', availableFrom: null, travel: null, governorates: [] }, false, NOW),
    ).toEqual({ ok: true, patch: { availabilityStatus: 'NOT_LOOKING' } });
    expect(checkAvailability({ status: 'OPEN', availableFrom: null, travel: null, governorates: [] }, false, NOW)).toEqual({
      ok: true,
      patch: { availabilityStatus: 'OPEN' },
    });
  });

  test('LIMITED and SELECTED_GOVERNORATES have no old value', () => {
    expect(
      checkAvailability({ status: 'LIMITED', availableFrom: null, travel: null, governorates: [] }, false, NOW),
    ).toEqual({ ok: false, errors: {} });
    expect(
      checkAvailability(
        { status: 'OPEN', availableFrom: null, travel: 'SELECTED_GOVERNORATES', governorates: ['Cairo'] },
        false,
        NOW,
      ),
    ).toEqual({ ok: false, errors: {} });
  });
});
