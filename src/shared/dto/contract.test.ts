import {
  AddRoleInput,
  CreateProjectInput,
  UpdateProjectInput,
  UpdateRoleInput,
  isNotInThePast,
} from './project';
import { CreateTalentProfileInput, UpdateTalentProfileInput, isAdultDob } from './talent';
import { CreateUploadUrlInput, CreateUploadUrlResponse } from './media';
import { CLIENT_LINK_DEFAULT_EXPIRY_DAYS, CreateClientLinkInput } from './client-link';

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

  it('refuses a past shoot start on a PATCH too', () => {
    const result = UpdateProjectInput.safeParse({ shootStart: iso(-30 * DAY) });
    expect(result.success).toBe(false);
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['shootStart']);
  });

  // Round 4 (SET1-CONTRACT §G): the deadline is judged by Cairo calendar
  // days — src/lib/apply-deadline.ts on the client, PROJECT_APPLY_DEADLINE_*
  // on the server. The schemas carry no instant rule for it: an instant
  // comparison refuses input the day rules allow.
  it('leaves the deadline day rules to apply-deadline.ts: no past-instant refine', () => {
    expect(UpdateProjectInput.safeParse({ applyDeadline: iso(-30 * DAY) }).success).toBe(true);
    expect(
      CreateProjectInput.safeParse({ ...projectBase, applyDeadline: iso(-30 * DAY) }).success,
    ).toBe(true);
  });

  it('accepts a deadline on the same Cairo day as a shoot start stored at Cairo midnight', () => {
    // 22:00 UTC on the 19th is 00:00 on the 20th in Cairo (winter, UTC+2);
    // the deadline for the 20th is stored at 00:00 UTC — two hours "after".
    const sameDay = {
      shootStart: '2099-01-19T22:00:00.000Z',
      shootEnd: '2099-01-22T00:00:00.000Z',
      applyDeadline: '2099-01-20T00:00:00.000Z',
    };
    expect(UpdateProjectInput.safeParse({ shootMode: 'RANGE', ...sameDay }).success).toBe(true);
    expect(CreateProjectInput.safeParse({ ...projectBase, ...sameDay }).success).toBe(true);
  });

  it('accepts a deadline on the first shoot day in both shoot modes', () => {
    const deadline = '2099-01-20T00:00:00.000Z';
    expect(
      UpdateProjectInput.safeParse({
        shootMode: 'RANGE',
        shootStart: deadline,
        shootEnd: '2099-01-22T00:00:00.000Z',
        applyDeadline: deadline,
      }).success,
    ).toBe(true);
    expect(
      UpdateProjectInput.safeParse({
        shootMode: 'DAYS',
        shootDays: ['2099-01-22', '2099-01-20'],
        applyDeadline: deadline,
      }).success,
    ).toBe(true);
  });

  it('still refuses a shoot that ends before it starts', () => {
    const result = UpdateProjectInput.safeParse({
      shootMode: 'RANGE',
      shootStart: '2099-01-22T00:00:00.000Z',
      shootEnd: '2099-01-20T00:00:00.000Z',
    });
    expect(result.success === false && result.error.issues[0]?.path).toEqual(['shootEnd']);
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

describe('CreateUploadUrlInput', () => {
  // Self-tapes were removed (2026-12-18): the app no longer uploads tapes.
  it('has no TAPE purpose any more', () => {
    const video = { kind: 'VIDEO', contentType: 'video/mp4', sizeBytes: 1024 } as const;
    expect(CreateUploadUrlInput.safeParse({ ...video, purpose: 'TAPE' }).success).toBe(false);
    expect(CreateUploadUrlInput.safeParse(video).success).toBe(true);
  });
});

describe('CreateClientLinkInput', () => {
  const link = {
    name: 'Shortlist',
    roleId: 'r1',
    applicationIds: ['a1'],
    includePhotos: true,
    includeNotes: false,
    requirePin: false,
    expiresInDays: CLIENT_LINK_DEFAULT_EXPIRY_DAYS,
  };

  // The app sends includeTapes: false until backend step 3 is deployed.
  it('takes includeTapes while the deployed backend may require it', () => {
    expect(CreateClientLinkInput.safeParse({ ...link, includeTapes: false }).success).toBe(true);
  });

  it('does not need it once the backend ignores it', () => {
    expect(CreateClientLinkInput.safeParse(link).success).toBe(true);
  });
});

describe('CreateUploadUrlResponse', () => {
  it('accepts a presign with no public URL — private uploads have none', () => {
    expect(
      CreateUploadUrlResponse.safeParse({
        key: 'talent/t1/private/abc.mp4',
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
