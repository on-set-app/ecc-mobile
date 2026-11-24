import {
  AddRoleInput,
  CreateProjectInput,
  UpdateProjectInput,
  UpdateRoleInput,
  isNotInThePast,
} from './project';
import { CreateTapeRequestInput } from './tape-request';
import { CreateTalentProfileInput, UpdateTalentProfileInput, isAdultDob } from './talent';
import { CreateUploadUrlResponse } from './media';

// These mirror the backend's own spec files. They exist because the mobile
// copy is a hand-ported zod 4 translation of a zod 3 source: the shapes can
// drift silently, and a refinement that quietly stopped firing would let the
// app send a payload the server answers with a 400 it has no copy for.

const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

const projectBase = {
  title: 'Ramadan series',
  type: 'TV' as const,
  description: 'A drama set in Cairo over one summer.',
  city: 'Nasr City',
  governorate: 'Cairo',
};

describe('project schedule dates', () => {
  it('allows a day of slack, so local midnight in Cairo is not "yesterday"', () => {
    expect(isNotInThePast(iso(-DAY + 60_000))).toBe(true);
    expect(isNotInThePast(iso(-DAY - 60_000))).toBe(false);
  });

  it('refuses a shoot that already happened', () => {
    const result = CreateProjectInput.safeParse({ ...projectBase, shootStart: iso(-30 * DAY) });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['shootStart']);
  });

  it('refuses a past deadline on a PATCH too', () => {
    const result = UpdateProjectInput.safeParse({ applyDeadline: iso(-30 * DAY) });
    expect(result.success).toBe(false);
  });

  it('accepts future dates', () => {
    expect(
      CreateProjectInput.safeParse({
        ...projectBase,
        applyDeadline: iso(10 * DAY),
        shootStart: iso(20 * DAY),
        shootEnd: iso(25 * DAY),
      }).success,
    ).toBe(true);
  });

  it('refuses a governorate that is not a taxonomy key', () => {
    // The app submits keys; a free string reached the column every filter
    // matches on, and nothing matched it afterwards.
    expect(CreateProjectInput.safeParse({ ...projectBase, governorate: 'CAIRO' }).success).toBe(
      false,
    );
  });
});

describe('tape request dueAt', () => {
  const base = { instructions: 'Two takes, head and shoulders.' };

  it('refuses a request that is overdue on arrival', () => {
    expect(CreateTapeRequestInput.safeParse({ ...base, dueAt: iso(-DAY) }).success).toBe(false);
  });

  it('accepts a future one, and no date at all', () => {
    expect(CreateTapeRequestInput.safeParse({ ...base, dueAt: iso(DAY) }).success).toBe(true);
    expect(CreateTapeRequestInput.safeParse(base).success).toBe(true);
  });
});

describe('talent date of birth', () => {
  const YEAR = 365.25 * DAY;
  const talentBase = {
    displayName: 'Salma',
    gender: 'FEMALE' as const,
    governorate: 'Aswan',
    categories: ['ACTOR'],
  };

  it('refuses anyone under eighteen — the marketplace is adult-only', () => {
    expect(isAdultDob(iso(-16 * YEAR))).toBe(false);
    expect(
      CreateTalentProfileInput.safeParse({ ...talentBase, dob: iso(-16 * YEAR) }).success,
    ).toBe(false);
  });

  it('accepts an adult, and refuses an impossible age', () => {
    expect(isAdultDob(iso(-30 * YEAR))).toBe(true);
    expect(isAdultDob(iso(-140 * YEAR))).toBe(false);
    expect(isAdultDob('not a date')).toBe(false);
  });

  it('refuses a dob on a PATCH — it is set once', () => {
    expect(UpdateTalentProfileInput.safeParse({ dob: iso(-30 * YEAR) }).success).toBe(false);
  });

  it('still accepts a PATCH that simply omits it', () => {
    expect(UpdateTalentProfileInput.safeParse({ bio: 'Hello' }).success).toBe(true);
  });
});

describe('CreateUploadUrlResponse', () => {
  it('accepts a presign with no public URL — TAPE uploads have none', () => {
    expect(
      CreateUploadUrlResponse.safeParse({
        key: 'talent/t1/tape/abc.mp4',
        uploadUrl: 'https://example.com/put',
        expiresAt: new Date().toISOString(),
        headers: {},
      }).success,
    ).toBe(true);
  });
});

// Production round 1 — mirrors ecc-backend/src/shared/dto/project.shoot-days.spec.ts.
describe('shoot days, pin and role writes (production round 1)', () => {
  const day = (offsetDays: number) => iso(offsetDays * DAY).slice(0, 10);

  it('DAYS derives shootStart/shootEnd from the sorted days', () => {
    const parsed = CreateProjectInput.parse({
      ...projectBase,
      shootMode: 'DAYS',
      shootDays: [day(20), day(10)],
    });
    expect(parsed.shootDays).toEqual([day(10), day(20)]);
    expect(parsed.shootStart).toBe(`${day(10)}T00:00:00.000Z`);
    expect(parsed.shootEnd).toBe(`${day(20)}T00:00:00.000Z`);
  });

  it('DAYS needs days, RANGE refuses them, duplicates refused', () => {
    expect(CreateProjectInput.safeParse({ ...projectBase, shootMode: 'DAYS' }).success).toBe(false);
    expect(
      CreateProjectInput.safeParse({ ...projectBase, shootMode: 'RANGE', shootDays: [day(9)] })
        .success,
    ).toBe(false);
    expect(
      UpdateProjectInput.safeParse({ shootMode: 'DAYS', shootDays: [day(9), day(9)] }).success,
    ).toBe(false);
  });

  it('a partial update without schedule fields stays empty (no defaults leak in)', () => {
    expect(UpdateProjectInput.parse({ title: 'Ramadan series' })).toEqual({
      title: 'Ramadan series',
    });
  });

  it('lat/lng travel together and are range-checked', () => {
    expect(CreateProjectInput.safeParse({ ...projectBase, lat: 30.04, lng: 31.23 }).success).toBe(
      true,
    );
    expect(CreateProjectInput.safeParse({ ...projectBase, lat: 30.04 }).success).toBe(false);
    expect(UpdateProjectInput.safeParse({ lat: 95, lng: 31 }).success).toBe(false);
    expect(UpdateProjectInput.safeParse({ lat: null, lng: null }).success).toBe(true);
  });

  it('role gender is required MALE/FEMALE; pay is PAID/UNPAID', () => {
    const role = {
      title: 'Lead',
      category: 'ACTOR',
      description: 'A long enough role description.',
      payStatus: 'PAID',
    } as const;
    expect(AddRoleInput.safeParse(role).success).toBe(false);
    expect(AddRoleInput.safeParse({ ...role, gender: 'OTHER' }).success).toBe(false);
    expect(AddRoleInput.safeParse({ ...role, gender: 'MALE' }).success).toBe(true);
    expect(
      AddRoleInput.safeParse({ ...role, gender: 'MALE', payStatus: 'BARTER' }).success,
    ).toBe(false);
    expect(UpdateRoleInput.safeParse({ gender: null }).success).toBe(false);
    expect(UpdateRoleInput.safeParse({ payStatus: 'UNPAID' }).success).toBe(true);
  });
});

describe('production round 2 contracts', () => {
  const role = {
    title: 'Lead',
    gender: 'FEMALE',
    category: 'ACTOR',
    description: 'A long enough role description.',
    payStatus: 'PAID',
  } as const;

  it('opens a project with no location (decision 6)', () => {
    const { city: _city, governorate: _governorate, ...noLocation } = projectBase;
    expect(CreateProjectInput.safeParse(noLocation).success).toBe(true);
  });

  it('role look ranges: bounds, either side, min <= max (decision 14)', () => {
    expect(
      AddRoleInput.safeParse({ ...role, heightMinCm: 170, heightMaxCm: 185, weightMaxKg: 80 })
        .success,
    ).toBe(true);
    expect(AddRoleInput.safeParse({ ...role, heightMinCm: 99 }).success).toBe(false);
    expect(AddRoleInput.safeParse({ ...role, weightMaxKg: 201 }).success).toBe(false);
    const inverted = AddRoleInput.safeParse({ ...role, heightMinCm: 190, heightMaxCm: 170 });
    expect(inverted.success === false && inverted.error.issues[0]?.path).toEqual(['heightMaxCm']);
    expect(UpdateRoleInput.safeParse({ weightMinKg: 80, weightMaxKg: 60 }).success).toBe(false);
    expect(UpdateRoleInput.safeParse({ heightMinCm: null }).success).toBe(true);
  });

  it('still refuses an inverted age range through the shared refine', () => {
    expect(AddRoleInput.safeParse({ ...role, ageMin: 40, ageMax: 30 }).success).toBe(false);
  });
});
