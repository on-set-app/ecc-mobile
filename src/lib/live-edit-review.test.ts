import {
  projectEditNeedsReview,
  projectLocationNeedsReview,
  roleEditNeedsReview,
  type RoleReviewedFields,
} from './live-edit-review';

const project = {
  title: 'Film',
  description: 'A story',
  type: 'FILM',
  city: 'Maadi',
  governorate: 'CAIRO',
};

describe('projectEditNeedsReview', () => {
  it('is false for an unchanged form, ignoring surrounding whitespace', () => {
    expect(projectEditNeedsReview(project, { ...project, title: ' Film ' })).toBe(false);
  });

  it.each(['title', 'description', 'type', 'city', 'governorate'] as const)(
    'is true when %s changes',
    (field) => {
      expect(projectEditNeedsReview(project, { ...project, [field]: 'changed' })).toBe(true);
    },
  );

  // Decision 6: a draft may carry no location (null) and a body may omit it.
  it('treats a missing location as unchanged, and picking one as a change', () => {
    const unplaced = { ...project, city: null, governorate: null };
    expect(
      projectEditNeedsReview(unplaced, { ...project, city: undefined, governorate: undefined }),
    ).toBe(false);
    expect(projectEditNeedsReview(unplaced, project)).toBe(true);
  });
});

describe('projectLocationNeedsReview', () => {
  const live = { city: 'Maadi', governorate: 'Cairo' };

  it('is false when the place is unchanged or not sent', () => {
    expect(projectLocationNeedsReview(live, { ...live })).toBe(false);
    expect(projectLocationNeedsReview(live, { city: undefined, governorate: undefined })).toBe(
      false,
    );
  });

  it('is true when the city or the governorate moves', () => {
    expect(projectLocationNeedsReview(live, { ...live, city: 'Zamalek' })).toBe(true);
    expect(projectLocationNeedsReview(live, { city: 'Dokki', governorate: 'Giza' })).toBe(true);
  });
});

const role: RoleReviewedFields = {
  title: 'Lead',
  description: 'Brief',
  gender: 'MALE',
  ageMin: 25,
  ageMax: 35,
  payStatus: 'PAID',
  payAmountEgp: 5000,
};

describe('roleEditNeedsReview', () => {
  it('treats a new role as reviewed', () => {
    expect(roleEditNeedsReview(null, role)).toBe(true);
  });

  it('is false when nothing reviewed changed', () => {
    expect(roleEditNeedsReview(role, { ...role })).toBe(false);
  });

  it.each([
    ['title', { title: 'Second lead' }],
    ['description', { description: 'New brief' }],
    ['gender', { gender: 'FEMALE' }],
    ['ageMin', { ageMin: 20 }],
    ['ageMax', { ageMax: 40 }],
    ['pay amount', { payAmountEgp: 6000 }],
    ['pay status', { payStatus: 'UNPAID', payAmountEgp: null }],
  ])('is true when %s changes', (_label, change) => {
    expect(roleEditNeedsReview(role, { ...role, ...change })).toBe(true);
  });

  it('ignores a stale amount on an unpaid role', () => {
    const unpaid = { ...role, payStatus: 'UNPAID', payAmountEgp: 100 };
    expect(roleEditNeedsReview(unpaid, { ...unpaid, payAmountEgp: null })).toBe(false);
  });
});

describe('roleEditNeedsReview — look ranges (decision 14)', () => {
  it('sends a live role back to review when a height or weight bound moves', () => {
    expect(roleEditNeedsReview(role, { ...role, heightMinCm: 175 })).toBe(true);
    expect(
      roleEditNeedsReview({ ...role, weightMaxKg: 80 }, { ...role, weightMaxKg: null }),
    ).toBe(true);
  });

  it('treats an absent range and a null one as the same open range', () => {
    expect(
      roleEditNeedsReview({ ...role, heightMinCm: null }, { ...role, heightMinCm: undefined }),
    ).toBe(false);
  });
});
