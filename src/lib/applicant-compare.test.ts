import {
  COMPARE_MAX,
  canCompare,
  compareColumn,
  compareColumnWidth,
  compareRequirements,
  compareTapeState,
  isRejectable,
  parseCompareIds,
  serializeCompareIds,
  type CompareSource,
} from './applicant-compare';
import type { ApplicationView } from '../shared/dto/application';

const ROLE = {
  title: 'Lead',
  gender: null,
  ageMin: 25,
  ageMax: 40,
  heightMinCm: 165,
  heightMaxCm: 180,
  weightMinKg: null,
  weightMaxKg: 70,
  dialects: ['EGYPTIAN', 'LEVANTINE'] as ('EGYPTIAN' | 'LEVANTINE')[],
  requiredSkills: ['a', 'b', 'c'],
};

function makeApp(overrides: Partial<ApplicationView> = {}): ApplicationView {
  return {
    id: 'a1',
    roleId: 'r1',
    talentId: 't1',
    status: 'SUBMITTED',
    note: null,
    selectedMediaIds: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    talent: {
      id: 't1',
      displayName: 'Mona Adel',
      primaryPhotoUrl: null,
      city: 'Cairo',
      governorate: 'Cairo',
      ageYears: 30,
      gender: 'FEMALE',
      categories: ['ACTOR'],
      highlightSkills: [],
      isMinor: false,
      verifiedAt: '2026-10-01T00:00:00.000Z',
    },
    role: null,
    activeBookingId: null,
    hasTape: false,
    skillMatch: { requiredHits: 2, requiredTotal: 3, preferredHits: 0, preferredTotal: 0 },
    ...overrides,
  } as ApplicationView;
}

function source(overrides: Partial<CompareSource> = {}): CompareSource {
  return {
    app: makeApp(),
    profile: {
      heightCm: 172,
      weightKg: 64,
      dialects: ['EGYPTIAN'],
      languages: ['ENGLISH'],
      governorate: 'Cairo',
    },
    tapeRequests: [],
    ...overrides,
  };
}

describe('canCompare', () => {
  it('needs 2 to 4 people of one role', () => {
    const r1 = { roleId: 'r1' };
    expect(canCompare([r1])).toBe(false);
    expect(canCompare([r1, r1])).toBe(true);
    expect(canCompare([r1, r1, r1, r1])).toBe(true);
    expect(canCompare([r1, r1, r1, r1, r1])).toBe(false);
    expect(canCompare([r1, { roleId: 'r2' }])).toBe(false);
  });
});

describe('parseCompareIds / serializeCompareIds', () => {
  it('round-trips', () => {
    expect(parseCompareIds(serializeCompareIds(['a', 'b', 'c']))).toEqual(['a', 'b', 'c']);
  });

  it('trims, de-duplicates and caps at COMPARE_MAX', () => {
    expect(parseCompareIds(' a, b ,,a,c,d,e')).toEqual(['a', 'b', 'c', 'd'].slice(0, COMPARE_MAX));
    expect(parseCompareIds(['a,b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(parseCompareIds(undefined)).toEqual([]);
    expect(parseCompareIds('')).toEqual([]);
  });
});

describe('compareTapeState', () => {
  it('prefers a received tape, then an open request', () => {
    expect(compareTapeState(true, [{ status: 'REQUESTED' }])).toBe('received');
    expect(compareTapeState(false, [{ status: 'CANCELLED' }, { status: 'REQUESTED' }])).toBe(
      'requested',
    );
    expect(compareTapeState(false, [{ status: 'DECLINED' }])).toBe('none');
    expect(compareTapeState(false, null)).toBe('none');
  });
});

describe('isRejectable', () => {
  it('matches the server: only live applications', () => {
    expect(isRejectable('SUBMITTED')).toBe(true);
    expect(isRejectable('SHORTLISTED')).toBe(true);
    expect(isRejectable('REJECTED')).toBe(false);
    expect(isRejectable('WITHDRAWN')).toBe(false);
    expect(isRejectable('BOOKED')).toBe(false);
  });
});

describe('compareRequirements', () => {
  it('takes the brief from the role and the place from the project', () => {
    expect(compareRequirements(ROLE, 'Giza')).toEqual({
      ageMin: 25,
      ageMax: 40,
      heightMinCm: 165,
      heightMaxCm: 180,
      weightMinKg: null,
      weightMaxKg: 70,
      governorate: 'Giza',
      dialects: ['EGYPTIAN', 'LEVANTINE'],
      requiredSkillCount: 3,
    });
    expect(compareRequirements(ROLE, '').governorate).toBeNull();
  });
});

describe('compareColumn', () => {
  it('lays the applicant out against the role', () => {
    const col = compareColumn(source(), ROLE, true);
    expect(col).toMatchObject({
      applicationId: 'a1',
      name: 'Mona Adel',
      verified: true,
      age: 30,
      ageFit: 'in',
      heightCm: 172,
      heightFit: 'in',
      weightKg: 64,
      weightFit: 'in',
      governorate: 'Cairo',
      dialectHits: { hits: 1, total: 2 },
      languages: ['ENGLISH'],
      requiredSkills: { hits: 2, total: 3 },
      tape: 'none',
      canShortlist: true,
      canReject: true,
    });
  });

  it('flags an age outside the range', () => {
    const app = makeApp();
    const older = makeApp({ talent: { ...app.talent!, ageYears: 52 } });
    expect(compareColumn(source({ app: older }), ROLE, true)?.ageFit).toBe('above');
  });

  it('marks height and weight outside the role range', () => {
    const col = compareColumn(
      source({
        profile: {
          heightCm: 160,
          weightKg: 75,
          dialects: [],
          languages: [],
          governorate: 'Cairo',
        },
      }),
      ROLE,
      true,
    );
    expect(col).toMatchObject({ heightFit: 'below', weightFit: 'above' });
  });

  it('marks a value the talent did not give as missing, never as a miss', () => {
    const col = compareColumn(
      source({
        profile: {
          heightCm: null,
          weightKg: null,
          dialects: [],
          languages: [],
          governorate: 'Cairo',
        },
      }),
      ROLE,
      true,
    );
    expect(col).toMatchObject({ heightFit: 'missing', weightFit: 'missing' });
  });

  it('has no height or weight marking when the role sets no range', () => {
    const col = compareColumn(
      source(),
      { ...ROLE, heightMinCm: null, heightMaxCm: null, weightMinKg: null, weightMaxKg: null },
      true,
    );
    expect(col).toMatchObject({ heightCm: 172, heightFit: null, weightKg: 64, weightFit: null });
  });

  it('works without the public profile', () => {
    const col = compareColumn(source({ profile: null, tapeRequests: null }), ROLE, true);
    expect(col).toMatchObject({
      heightCm: null,
      heightFit: 'missing',
      weightKg: null,
      weightFit: 'missing',
      languages: [],
      dialectHits: { hits: 0, total: 2 },
    });
  });

  it('has no dialect or skill count when the role asks for none', () => {
    const col = compareColumn(
      source({ app: makeApp({ skillMatch: null }) }),
      { ...ROLE, dialects: [] },
      true,
    );
    expect(col?.dialectHits).toBeNull();
    expect(col?.requiredSkills).toBeNull();
  });

  it('offers only the actions the status allows', () => {
    const shortlisted = compareColumn(source({ app: makeApp({ status: 'SHORTLISTED' }) }), ROLE, true);
    expect(shortlisted).toMatchObject({ canShortlist: false, canReject: true });
    const rejected = compareColumn(source({ app: makeApp({ status: 'REJECTED' }) }), ROLE, true);
    expect(rejected).toMatchObject({ canShortlist: false, canReject: false });
    const closedCall = compareColumn(source(), ROLE, false);
    expect(closedCall).toMatchObject({ canShortlist: false, canReject: true });
  });

  it('skips an application without a talent preview', () => {
    expect(compareColumn(source({ app: makeApp({ talent: null }) }), ROLE, true)).toBeNull();
  });
});

describe('compareColumnWidth', () => {
  it('splits the width evenly when it fits, else scrolls at the minimum', () => {
    expect(compareColumnWidth(270, 2, 120)).toBe(135);
    expect(compareColumnWidth(270, 3, 120)).toBe(120);
    expect(compareColumnWidth(270, 0, 120)).toBe(120);
  });
});
