import type { TalentPublicView } from '../shared/dto/talent';

import {
  availabilityDraft,
  checkAvailability,
  takesAvailableFrom,
  toggleGovernorate,
  type AvailabilityDraft,
} from './availability-form';

// 10:00 in Cairo on 21 Dec 2026.
const NOW = new Date('2026-12-21T08:00:00Z');

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

type Source = Parameters<typeof availabilityDraft>[0];

const NEW = { knowsNewLists: true, knowsStatus: true } as const;
const OLD = { knowsNewLists: false, knowsStatus: true } as const;
// The editor opened on an unknown status and no travel answer: everything picked counts as a change.
const BLANK: AvailabilityDraft = { status: null, availableFrom: null, travel: null, governorates: [] };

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

  test('an absent or unknown status stays unset', () => {
    expect(availabilityDraft(source({ availabilityStatus: 'ON_HOLD' as never }), NOW).status).toBeNull();
    expect(availabilityDraft({ travelReadiness: null } as Source, NOW)).toEqual({
      status: null,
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

  test('governorate keys this build does not know are kept, last', () => {
    expect(
      availabilityDraft(
        source({ travelReadiness: 'SELECTED_GOVERNORATES', travelGovernorates: ['NewGov', 'Giza'] }),
        NOW,
      ).governorates,
    ).toEqual(['Giza', 'NewGov']);
    expect(toggleGovernorate(['Giza', 'NewGov'], 'Cairo')).toEqual(['Cairo', 'Giza', 'NewGov']);
  });
});

describe('checkAvailability: a server that knows the B3a lists', () => {
  test('LIMITED from a day, with selected governorates', () => {
    expect(
      checkAvailability(
        { status: 'LIMITED', availableFrom: '2027-01-10', travel: 'SELECTED_GOVERNORATES', governorates: ['Cairo'] },
        BLANK,
        NEW,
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
      checkAvailability({ status: 'OPEN', availableFrom: '2027-01-10', travel: 'ALL_EGYPT', governorates: [] }, BLANK, NEW, NOW),
    ).toEqual({
      ok: true,
      patch: { availabilityStatus: 'OPEN', travelReadiness: 'ALL_EGYPT', travelGovernorates: [] },
    });
  });

  test('no travel answer leaves travel alone', () => {
    expect(
      checkAvailability({ status: 'NOT_AVAILABLE', availableFrom: null, travel: null, governorates: [] }, BLANK, NEW, NOW),
    ).toEqual({ ok: true, patch: { availabilityStatus: 'NOT_AVAILABLE' } });
  });

  test('the day: tomorrow to 366 days ahead', () => {
    const draft = { status: 'NOT_AVAILABLE' as const, travel: null, governorates: [] };
    expect(checkAvailability({ ...draft, availableFrom: '2026-12-21' }, BLANK, NEW, NOW)).toEqual({
      ok: false,
      errors: { availableFrom: 'window' },
    });
    expect(checkAvailability({ ...draft, availableFrom: '2026-12-22' }, BLANK, NEW, NOW)).toMatchObject({ ok: true });
    expect(checkAvailability({ ...draft, availableFrom: '2027-12-22' }, BLANK, NEW, NOW)).toMatchObject({ ok: true });
    expect(checkAvailability({ ...draft, availableFrom: '2027-12-23' }, BLANK, NEW, NOW)).toMatchObject({ ok: false });
  });

  test('SELECTED_GOVERNORATES needs one', () => {
    expect(
      checkAvailability(
        { status: 'OPEN', availableFrom: null, travel: 'SELECTED_GOVERNORATES', governorates: [] },
        BLANK,
        NEW,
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
        BLANK,
        OLD,
        NOW,
      ),
    ).toEqual({
      ok: true,
      patch: { availabilityStatus: 'BUSY', busyUntil: '2027-01-09', travelReadiness: 'OWN_GOVERNORATE' },
    });
  });

  test('NOT_AVAILABLE with no day goes as NOT_LOOKING; OPEN as OPEN', () => {
    expect(
      checkAvailability({ status: 'NOT_AVAILABLE', availableFrom: null, travel: null, governorates: [] }, BLANK, OLD, NOW),
    ).toEqual({ ok: true, patch: { availabilityStatus: 'NOT_LOOKING' } });
    expect(checkAvailability({ status: 'OPEN', availableFrom: null, travel: null, governorates: [] }, BLANK, OLD, NOW)).toEqual({
      ok: true,
      patch: { availabilityStatus: 'OPEN' },
    });
  });

  test('LIMITED and SELECTED_GOVERNORATES have no old value', () => {
    expect(
      checkAvailability({ status: 'LIMITED', availableFrom: null, travel: null, governorates: [] }, BLANK, OLD, NOW),
    ).toEqual({ ok: false, errors: {} });
    expect(
      checkAvailability(
        { status: 'OPEN', availableFrom: null, travel: 'SELECTED_GOVERNORATES', governorates: ['Cairo'] },
        BLANK,
        OLD,
        NOW,
      ),
    ).toEqual({ ok: false, errors: {} });
  });
});

describe('checkAvailability: only what changed goes', () => {
  test('an untouched old travel value (INTERNATIONAL) is not rewritten', () => {
    const initial = availabilityDraft(source({ travelReadiness: 'INTERNATIONAL' }), NOW);
    expect(initial.travel).toBe('ALL_EGYPT');
    expect(checkAvailability({ ...initial, status: 'NOT_AVAILABLE' }, initial, NEW, NOW)).toEqual({
      ok: true,
      patch: { availabilityStatus: 'NOT_AVAILABLE' },
    });
  });

  test('an untouched status is not sent; an unknown one stays unknown', () => {
    const initial = availabilityDraft(source({ availabilityStatus: 'ON_HOLD' as never }), NOW);
    expect(checkAvailability({ ...initial, travel: 'OWN_GOVERNORATE' }, initial, NEW, NOW)).toEqual({
      ok: true,
      patch: { travelReadiness: 'OWN_GOVERNORATE', travelGovernorates: [] },
    });
    expect(checkAvailability(initial, initial, NEW, NOW)).toEqual({ ok: true, patch: {} });
  });

  test('a server without the profile phase never gets a status', () => {
    const draft: AvailabilityDraft = { status: 'OPEN', availableFrom: null, travel: 'ALL_EGYPT', governorates: [] };
    expect(checkAvailability(draft, BLANK, { knowsNewLists: false, knowsStatus: false }, NOW)).toEqual({
      ok: true,
      patch: { travelReadiness: 'ALL_EGYPT' },
    });
  });

  test('a stored day out of the window does not block a travel change', () => {
    const initial: AvailabilityDraft = {
      status: 'NOT_AVAILABLE',
      availableFrom: '2028-06-01',
      travel: 'ALL_EGYPT',
      governorates: [],
    };
    expect(checkAvailability({ ...initial, travel: 'OWN_GOVERNORATE' }, initial, NEW, NOW)).toEqual({
      ok: true,
      patch: { travelReadiness: 'OWN_GOVERNORATE', travelGovernorates: [] },
    });
  });

  test('unknown governorate keys go back as they came', () => {
    const initial = availabilityDraft(
      source({ travelReadiness: 'SELECTED_GOVERNORATES', travelGovernorates: ['NewGov'] }),
      NOW,
    );
    const draft = { ...initial, governorates: toggleGovernorate(initial.governorates, 'Cairo') };
    expect(checkAvailability(draft, initial, NEW, NOW)).toEqual({
      ok: true,
      patch: { travelReadiness: 'SELECTED_GOVERNORATES', travelGovernorates: ['Cairo', 'NewGov'] },
    });
  });
});
