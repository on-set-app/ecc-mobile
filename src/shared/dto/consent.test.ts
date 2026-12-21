import {
  CONSENT_TICK_VERSIONS,
  ConsentContextTypeValues,
  ConsentKindValues,
  ConsentTickKindValues,
  currentConsentVersion,
  isConsentKind,
  isConsentTickKind,
} from '../constants/consents';
import { TokenPair } from './auth';
import { CreateApplicationInput } from './application';
import { IssueBookingInput } from './booking';
import { ConsentsInput, MyConsentPageEnvelope, MyConsentViewSchema } from './consent';
import { PlanViewSchema, SetPlanInput } from './plan';
import { SubmitProjectInput } from './project';
import { CreateReportInput } from './report';

const TICK = { kind: 'APPLY_SHARE_PROFILE', version: '2026-12-21' };

describe('consent constants', () => {
  it('has a non-empty version list for every tick kind, current 2026-12-21', () => {
    for (const kind of ConsentTickKindValues) {
      expect(CONSENT_TICK_VERSIONS[kind].length).toBeGreaterThan(0);
      expect(currentConsentVersion(kind)).toBe('2026-12-21');
    }
  });

  it('counts every tick kind as a stored kind, and Terms / Privacy as stored but not ticks', () => {
    for (const kind of ConsentTickKindValues) expect(isConsentKind(kind)).toBe(true);
    expect(isConsentKind('TERMS')).toBe(true);
    expect(isConsentTickKind('TERMS')).toBe(false);
    expect(isConsentKind('SIGNUP_AGE_CONFIRMATION')).toBe(false);
    expect(ConsentKindValues).toHaveLength(8);
  });

  it('names the five contexts a tick is stored for', () => {
    expect(ConsentContextTypeValues).toEqual(['APPLICATION', 'PROJECT', 'BOOKING', 'REPORT', 'PLAN_CHANGE']);
  });
});

describe('consents input', () => {
  it('takes tick kinds with a version, at most once each', () => {
    expect(ConsentsInput.safeParse([TICK]).success).toBe(true);
    expect(ConsentsInput.safeParse([]).success).toBe(true);
    expect(ConsentsInput.safeParse([TICK, TICK]).success).toBe(false);
  });

  it('refuses Terms, an empty version and an over-long version', () => {
    expect(ConsentsInput.safeParse([{ kind: 'TERMS', version: '2026-07-27-placeholder' }]).success).toBe(false);
    expect(ConsentsInput.safeParse([{ ...TICK, version: '' }]).success).toBe(false);
    expect(ConsentsInput.safeParse([{ ...TICK, version: 'x'.repeat(41) }]).success).toBe(false);
  });

  it('is optional on the four actions and on the plan change', () => {
    expect(CreateApplicationInput.safeParse({}).success).toBe(true);
    expect(CreateApplicationInput.safeParse({ consents: [TICK] }).success).toBe(true);
    expect(IssueBookingInput.safeParse({}).success).toBe(true);
    expect(SubmitProjectInput.safeParse({}).success).toBe(true);
    expect(
      SubmitProjectInput.safeParse({ consents: [{ kind: 'PROJECT_LEGITIMATE_CASTING', version: '2026-12-21' }] })
        .success,
    ).toBe(true);
    expect(
      CreateReportInput.safeParse({ subjectType: 'PROJECT', subjectId: 'p1', reason: 'SPAM' }).success,
    ).toBe(true);
    expect(SetPlanInput.safeParse({ plan: 'PRO' }).success).toBe(true);
    expect(SetPlanInput.safeParse({ plan: 'GOLD' }).success).toBe(false);
  });
});

describe('GET /v1/me/consents', () => {
  it('parses an unknown kind and context type instead of failing', () => {
    const row = {
      id: 'ck1',
      kind: 'GUARDIAN_CONSENT',
      version: 'v9',
      locale: 'ar',
      acceptedAt: '2026-12-21T10:00:00.000Z',
      context: { type: 'CHILD_PROFILE', id: 'c1' },
    };
    expect(MyConsentViewSchema.safeParse(row).success).toBe(true);
    expect(MyConsentViewSchema.safeParse({ ...row, kind: 'TERMS', context: null }).success).toBe(true);
  });

  it('reads the page envelope with a null cursor on the last page', () => {
    expect(MyConsentPageEnvelope.safeParse({ items: [], nextCursor: null }).success).toBe(true);
    expect(MyConsentPageEnvelope.safeParse({ items: [] }).success).toBe(false);
  });
});

describe('plans', () => {
  it('reads the plan view', () => {
    expect(PlanViewSchema.safeParse({ plan: 'FREE', planChangedAt: null }).success).toBe(true);
    expect(PlanViewSchema.safeParse({ plan: 'PRO', planChangedAt: '2026-12-21T10:00:00.000Z' }).success).toBe(true);
    expect(PlanViewSchema.safeParse({ plan: 'TRIAL', planChangedAt: null }).success).toBe(false);
  });

  it('keeps plan and planChangedAt optional on the token pair user', () => {
    const base = {
      accessToken: 'a',
      refreshToken: 'r',
      expiresIn: 900,
      user: { id: 'u1', role: 'TALENT', roleConfirmed: true, locale: 'ar' },
    };
    expect(TokenPair.safeParse(base).success).toBe(true);
    const withPlan = { ...base, user: { ...base.user, plan: 'PRO', planChangedAt: null } };
    expect(TokenPair.parse(withPlan).user.plan).toBe('PRO');
  });
});
