import { LEGAL_DOC_VERSIONS } from '../shared/constants/legal';
import { Roles } from '../shared/enums';
import type { FunnelState } from '../store/funnel';

import { AUTH_ROUTES, SIGNUP_ENTRY_ROUTE, TALENT_FUNNEL_ROUTES, VERIFY_NOTICES } from './auth-routes';
import {
  CODE_SOURCES,
  EMAIL_STATUS,
  EMAIL_STEPS,
  SIGNUP_STEPS,
  VERIFY_OUTCOMES,
  accountTypeDraftPatch,
  accountTypeSelectionsForEmail,
  canContinueAccountType,
  draftAfterRoleCall,
  emailStatusFromResponse,
  emailStepAfterStatus,
  hasSignupTicket,
  lookUpEmailStatus,
  nextStepAfterEmailAndVerify,
  nextStepAfterVerify,
  resendWaitFromParam,
  roleFromAccountChoice,
  signInCompletionPlan,
  SignInCompletionError,
  signupBlockFromDraft,
  talentOnboardingEntryRoute,
  talentSignupStepIndex,
  verifyOutcomeFromError,
  codeScreenAfterNewCodeRequest,
  isSignInCompletionError,
  MAX_RESEND_WAIT_SECONDS,
  OTP_RESEND_SECONDS,
} from './signup-flow';

const err = (status: number, code?: string, params?: Record<string, unknown>) => ({
  status,
  code,
  params,
});

const EMAIL = 'mona@example.com';
const CONSENT = {
  termsVersion: LEGAL_DOC_VERSIONS.TERMS,
  privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY,
};

const funnel = (patch: Partial<FunnelState> = {}): FunnelState => ({
  acct: 'adult',
  categories: [],
  skills: [],
  fullName: '',
  ...patch,
});

describe('routes', () => {
  it('enters sign-up on the email screen', () => {
    expect(SIGNUP_ENTRY_ROUTE).toBe('/auth/email');
    expect(SIGNUP_ENTRY_ROUTE).toBe(AUTH_ROUTES.Email);
  });
});

describe('email status', () => {
  it.each([
    [{ exists: true }, EMAIL_STATUS.Exists],
    [{ exists: false }, EMAIL_STATUS.New],
    [{ exists: true, role: 'TALENT' }, EMAIL_STATUS.Exists],
  ])('reads %j', (body, expected) => {
    expect(emailStatusFromResponse(body)).toBe(expected);
  });

  it.each([[null], [undefined], [{}], [{ exists: 'yes' }], ['true'], [[]]])(
    'treats the malformed answer %j as unknown',
    (body) => {
      expect(emailStatusFromResponse(body)).toBe(EMAIL_STATUS.Unknown);
    },
  );

  it('resolves the server answer', async () => {
    await expect(lookUpEmailStatus(async () => ({ exists: true }))).resolves.toBe(
      EMAIL_STATUS.Exists,
    );
    await expect(lookUpEmailStatus(async () => ({ exists: false }))).resolves.toBe(
      EMAIL_STATUS.New,
    );
  });

  it.each([
    ['offline', err(0)],
    ['throttled', err(429)],
    ['too many checks', err(429, 'OTP_TOO_MANY_ATTEMPTS', { retryAfterSeconds: 240 })],
    ['the backstop limit', err(429, 'RATE_LIMITED')],
    ['an old server without the route', err(404)],
    ['a server error', err(500)],
    ['a thrown TypeError', new TypeError('Network request failed')],
  ])('falls back to unknown when the check fails: %s', async (_name, failure) => {
    await expect(
      lookUpEmailStatus(async () => {
        throw failure;
      }),
    ).resolves.toBe(EMAIL_STATUS.Unknown);
  });

  it('falls back to unknown when the check never answers', async () => {
    jest.useFakeTimers();
    try {
      const pending = lookUpEmailStatus(() => new Promise<unknown>(() => undefined), {
        timeoutMs: 1000,
      });
      jest.advanceTimersByTime(1000);
      await expect(pending).resolves.toBe(EMAIL_STATUS.Unknown);
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers sign-in only for a known account; anything else gets a code', () => {
    expect(emailStepAfterStatus(EMAIL_STATUS.Exists)).toBe(EMAIL_STEPS.OfferSignIn);
    expect(emailStepAfterStatus(EMAIL_STATUS.New)).toBe(EMAIL_STEPS.SendCode);
    // The fallback: carry on as `exists: false`.
    expect(emailStepAfterStatus(EMAIL_STATUS.Unknown)).toBe(EMAIL_STEPS.SendCode);
  });
});

describe('verify outcome', () => {
  it.each([
    [err(409, 'SIGNUP_REQUIRED'), VERIFY_OUTCOMES.SignupRequired],
    [err(409, 'ACCOUNT_EXISTS', { role: 'TALENT' }), VERIFY_OUTCOMES.AccountExists],
    [err(400, 'OTP_INVALID'), VERIFY_OUTCOMES.CodeInvalid],
    [err(400, 'OTP_EXPIRED'), VERIFY_OUTCOMES.CodeExpired],
    [err(429, 'OTP_TOO_MANY_ATTEMPTS'), VERIFY_OUTCOMES.Failed],
    [err(403, 'ACCOUNT_LOCKED'), VERIFY_OUTCOMES.Failed],
    [err(0), VERIFY_OUTCOMES.Failed],
    [new Error('boom'), VERIFY_OUTCOMES.Failed],
  ])('classifies %j', (failure, expected) => {
    expect(verifyOutcomeFromError(failure)).toBe(expected);
  });
});

describe('flow decision table: email status x first verify -> next step', () => {
  const statuses = Object.values(EMAIL_STATUS);

  it.each(statuses)('status %s + signed in -> in, never the account-type screen', (status) => {
    expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.SignedIn)).toBe(
      SIGNUP_STEPS.SignedIn,
    );
  });

  // `exists` + SIGNUP_REQUIRED is the stale answer (the account went away
  // between the two calls): the verify answer wins.
  it.each(statuses)('status %s + SIGNUP_REQUIRED -> account type', (status) => {
    expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.SignupRequired)).toBe(
      SIGNUP_STEPS.AccountType,
    );
  });

  it.each(statuses)('status %s + a wrong or expired code -> stay on the code screen', (status) => {
    expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.CodeInvalid)).toBe(
      SIGNUP_STEPS.Stay,
    );
    expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.CodeExpired)).toBe(
      SIGNUP_STEPS.Stay,
    );
    expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.Failed)).toBe(SIGNUP_STEPS.Stay);
  });

  it('existing accounts never reach account type, whatever the status said', () => {
    for (const status of statuses) {
      for (const signupSent of [false, true]) {
        for (const codeSource of Object.values(CODE_SOURCES)) {
          expect(
            nextStepAfterVerify({ outcome: VERIFY_OUTCOMES.SignedIn, signupSent, codeSource }),
          ).toBe(SIGNUP_STEPS.SignedIn);
          expect(
            nextStepAfterVerify({ outcome: VERIFY_OUTCOMES.AccountExists, signupSent, codeSource }),
          ).toBe(SIGNUP_STEPS.AccountExistsSheet);
        }
      }
      expect(nextStepAfterEmailAndVerify(status, VERIFY_OUTCOMES.SignedIn)).not.toBe(
        SIGNUP_STEPS.AccountType,
      );
    }
  });
});

describe('the last step: verify with the signup block', () => {
  it.each([VERIFY_OUTCOMES.CodeExpired, VERIFY_OUTCOMES.CodeInvalid])(
    'a carried code answering %s gets a new code and the code screen again',
    (outcome) => {
      expect(
        nextStepAfterVerify({ outcome, signupSent: true, codeSource: CODE_SOURCES.Carried }),
      ).toBe(SIGNUP_STEPS.ReaskCode);
    },
  );

  it('a mistyped code on the code screen is simply typed again', () => {
    expect(
      nextStepAfterVerify({
        outcome: VERIFY_OUTCOMES.CodeInvalid,
        signupSent: true,
        codeSource: CODE_SOURCES.Typed,
      }),
    ).toBe(SIGNUP_STEPS.Stay);
  });

  it('an expired code typed on the code screen gets a new code too', () => {
    expect(
      nextStepAfterVerify({
        outcome: VERIFY_OUTCOMES.CodeExpired,
        signupSent: true,
        codeSource: CODE_SOURCES.Typed,
      }),
    ).toBe(SIGNUP_STEPS.ReaskCode);
  });

  it('keeps the set-1 safety net', () => {
    expect(
      nextStepAfterVerify({
        outcome: VERIFY_OUTCOMES.AccountExists,
        signupSent: true,
        codeSource: CODE_SOURCES.Carried,
      }),
    ).toBe(SIGNUP_STEPS.AccountExistsSheet);
  });

  describe('the code screen after asking for a replacement code', () => {
    it('a code that went out: say so and start the resend timer', () => {
      expect(codeScreenAfterNewCodeRequest(null)).toEqual({
        notice: VERIFY_NOTICES.NewCodeSent,
        resendWaitSeconds: OTP_RESEND_SECONDS,
      });
      expect(codeScreenAfterNewCodeRequest(undefined)).toEqual({
        notice: VERIFY_NOTICES.NewCodeSent,
        resendWaitSeconds: OTP_RESEND_SECONDS,
      });
    });

    it('cooldown: nothing new was sent, Resend opens when the server says', () => {
      expect(
        codeScreenAfterNewCodeRequest(err(429, 'OTP_RESEND_COOLDOWN', { retryAfterSeconds: 12 })),
      ).toEqual({ notice: VERIFY_NOTICES.CodeJustSent, resendWaitSeconds: 12 });
      expect(
        codeScreenAfterNewCodeRequest(err(429, 'OTP_RESEND_COOLDOWN', { retryAfterSeconds: 4.2 })),
      ).toEqual({ notice: VERIFY_NOTICES.CodeJustSent, resendWaitSeconds: 5 });
    });

    it('cooldown without a wait: the usual timer', () => {
      expect(codeScreenAfterNewCodeRequest(err(429, 'OTP_RESEND_COOLDOWN'))).toEqual({
        notice: VERIFY_NOTICES.CodeJustSent,
        resendWaitSeconds: OTP_RESEND_SECONDS,
      });
    });

    it.each([
      ['offline', err(0)],
      ['throttled', err(429)],
      ['server error', err(500)],
      ['a thrown non-error', 'boom'],
    ])('%s: no claim that a code was sent, Resend available at once', (_name, failure) => {
      expect(codeScreenAfterNewCodeRequest(failure)).toEqual({
        notice: VERIFY_NOTICES.CodeExpired,
        resendWaitSeconds: 0,
      });
    });
  });

  describe('the resend wait carried to the code screen', () => {
    it.each([
      ['0', 0],
      ['12', 12],
      ['30', 30],
      [undefined, OTP_RESEND_SECONDS],
      ['', OTP_RESEND_SECONDS],
      ['-3', OTP_RESEND_SECONDS],
      ['abc', OTP_RESEND_SECONDS],
      ['1.5', OTP_RESEND_SECONDS],
      [['5'], OTP_RESEND_SECONDS],
      ['999999', MAX_RESEND_WAIT_SECONDS],
    ])('%j -> %s', (value, expected) => {
      expect(resendWaitFromParam(value)).toBe(expected);
    });
  });
});

describe('a verify that succeeded but could not be completed', () => {
  it('is told apart from a verify failure', () => {
    const cause = new Error('storage is full');
    const failure = new SignInCompletionError(cause);
    expect(isSignInCompletionError(failure)).toBe(true);
    expect(failure.cause).toBe(cause);
    expect(isSignInCompletionError(cause)).toBe(false);
    expect(isSignInCompletionError(err(401, 'OTP_INVALID'))).toBe(false);
    expect(isSignInCompletionError(null)).toBe(false);
  });
});

describe('account type: Continue', () => {
  it.each([
    [null, false, false],
    [null, true, false],
    [Roles.TALENT, false, false],
    [Roles.PRODUCER, false, false],
    [Roles.TALENT, true, true],
    [Roles.PRODUCER, true, true],
  ] as const)('role %s, consent %s -> enabled %s', (role, consent, expected) => {
    expect(canContinueAccountType({ role, consent })).toBe(expected);
  });

  it('writes role, consent versions and the address into the draft', () => {
    const own = funnel({ email: EMAIL, fullName: 'Mona Adel', categories: ['ACTOR'] });
    expect(accountTypeDraftPatch(own, Roles.PRODUCER, EMAIL, LEGAL_DOC_VERSIONS)).toEqual({
      acct: 'agent',
      email: EMAIL,
      consent: CONSENT,
    });
    expect(accountTypeDraftPatch(own, Roles.TALENT, EMAIL, LEGAL_DOC_VERSIONS).acct).toBe('adult');
  });

  it("drops another address's name, categories and skills", () => {
    const stale = funnel({
      email: 'someone-else@example.com',
      fullName: 'Someone Else',
      stageName: 'SE',
      categories: ['ACTOR'],
      skills: [{ skill: 'x' }],
    });
    expect(accountTypeDraftPatch(stale, Roles.TALENT, EMAIL, LEGAL_DOC_VERSIONS)).toEqual({
      acct: 'adult',
      email: EMAIL,
      consent: CONSENT,
      fullName: '',
      stageName: undefined,
      categories: [],
      skills: [],
    });
    // A draft with no address at all (an older build's funnel) is stale too.
    expect(
      accountTypeDraftPatch(funnel({ fullName: 'Old' }), Roles.TALENT, EMAIL, LEGAL_DOC_VERSIONS)
        .fullName,
    ).toBe('');
  });

  it('maps the stored account choice back to a role', () => {
    expect(roleFromAccountChoice('adult')).toBe(Roles.TALENT);
    expect(roleFromAccountChoice('agent')).toBe(Roles.PRODUCER);
  });

  it('restores the choice for the same address only', () => {
    const draft = funnel({ acct: 'agent', email: EMAIL, consent: CONSENT });
    expect(accountTypeSelectionsForEmail(draft, EMAIL, LEGAL_DOC_VERSIONS)).toEqual({
      role: Roles.PRODUCER,
      consent: true,
    });
    expect(accountTypeSelectionsForEmail(draft, 'other@example.com', LEGAL_DOC_VERSIONS)).toEqual({
      role: null,
      consent: false,
    });
    expect(accountTypeSelectionsForEmail(funnel(), EMAIL, LEGAL_DOC_VERSIONS)).toEqual({
      role: null,
      consent: false,
    });
  });

  it('asks for consent again when the documents changed since', () => {
    const draft = funnel({
      acct: 'adult',
      email: EMAIL,
      consent: { termsVersion: 'older', privacyVersion: LEGAL_DOC_VERSIONS.PRIVACY },
    });
    expect(accountTypeSelectionsForEmail(draft, EMAIL, LEGAL_DOC_VERSIONS)).toEqual({
      role: Roles.TALENT,
      consent: false,
    });
  });
});

describe('signup block from the draft', () => {
  const complete = funnel({ acct: 'agent', email: EMAIL, consent: CONSENT, fullName: ' Mona Adel ' });

  it('builds the block with the consent versions and the app language', () => {
    expect(signupBlockFromDraft(complete, EMAIL, 'ar', LEGAL_DOC_VERSIONS)).toEqual({
      ok: true,
      role: Roles.PRODUCER,
      signup: {
        fullName: 'Mona Adel',
        consent: { ...CONSENT, locale: 'ar' },
      },
    });
  });

  it.each([
    ['no consent', { consent: undefined }],
    ['another address', { email: 'other@example.com' }],
    ['outdated consent', { consent: { ...CONSENT, privacyVersion: 'older' } }],
  ])('sends the user back to account type: %s', (_name, patch) => {
    expect(signupBlockFromDraft({ ...complete, ...patch }, EMAIL, 'en', LEGAL_DOC_VERSIONS)).toEqual(
      { ok: false, route: AUTH_ROUTES.AccountType },
    );
  });

  it('sends the user back to the name step without a usable name', () => {
    expect(
      signupBlockFromDraft({ ...complete, fullName: ' M ' }, EMAIL, 'en', LEGAL_DOC_VERSIONS),
    ).toEqual({ ok: false, route: AUTH_ROUTES.Name });
  });

  it('expired-code recovery keeps role, consent and name', () => {
    // The draft is untouched by a dead code: the block built for the new
    // code is the one built for the first.
    const first = signupBlockFromDraft(complete, EMAIL, 'en', LEGAL_DOC_VERSIONS);
    expect(
      nextStepAfterVerify({
        outcome: VERIFY_OUTCOMES.CodeExpired,
        signupSent: true,
        codeSource: CODE_SOURCES.Carried,
      }),
    ).toBe(SIGNUP_STEPS.ReaskCode);
    expect(signupBlockFromDraft(complete, EMAIL, 'en', LEGAL_DOC_VERSIONS)).toEqual(first);
    expect(first).toMatchObject({ ok: true, role: Roles.PRODUCER });
  });
});

describe('sign-in completion plan', () => {
  it('a plain sign-in drops the draft and never confirms a role', () => {
    expect(signInCompletionPlan({ signupSent: false, draftRole: null })).toEqual({
      roleToConfirm: null,
      funnel: 'clear',
      clearPrelaunchRole: true,
    });
  });

  it('a plain sign-in ignores a role left in the draft', () => {
    expect(signInCompletionPlan({ signupSent: false, draftRole: Roles.PRODUCER })).toEqual({
      roleToConfirm: null,
      funnel: 'clear',
      clearPrelaunchRole: true,
    });
  });

  it('a talent sign-up confirms the picked role and keeps the draft for onboarding', () => {
    expect(signInCompletionPlan({ signupSent: true, draftRole: Roles.TALENT })).toEqual({
      roleToConfirm: Roles.TALENT,
      funnel: 'keep-profile-fields',
      clearPrelaunchRole: false,
    });
  });

  it('a producer sign-up confirms the picked role; nothing reads its draft', () => {
    expect(signInCompletionPlan({ signupSent: true, draftRole: Roles.PRODUCER })).toEqual({
      roleToConfirm: Roles.PRODUCER,
      funnel: 'clear',
      clearPrelaunchRole: false,
    });
  });

  // The server finishes a half-made row (a user with no profile) on the
  // sign-up verify and answers `isNewAccount: false`; that row may even
  // carry a confirmed role from the attempt that left it. Neither field is
  // an input: a verify that carried the `signup` block and succeeded is a
  // sign-up, and POST /auth/role always follows it.
  it('is the same plan whatever the server says about the row', () => {
    const input: Parameters<typeof signInCompletionPlan>[0] = {
      signupSent: true,
      draftRole: Roles.TALENT,
    };
    const expected = signInCompletionPlan(input);
    expect(expected.roleToConfirm).toBe(Roles.TALENT);
    for (const isNewAccount of [true, false, undefined]) {
      for (const roleConfirmed of [true, false]) {
        const answer = { ...input, isNewAccount, roleConfirmed };
        expect(signInCompletionPlan(answer)).toEqual(expected);
      }
    }
  });
});

describe('after POST /auth/role', () => {
  const failed = (
    patch: Partial<Parameters<typeof draftAfterRoleCall>[0]>,
  ): ReturnType<typeof draftAfterRoleCall> =>
    draftAfterRoleCall({
      confirmed: false,
      pickedRole: Roles.TALENT,
      accountRole: Roles.TALENT,
      accountRoleConfirmed: false,
      ...patch,
    });

  it('keeps the draft when the role was confirmed', () => {
    expect(failed({ confirmed: true, accountRole: Roles.PRODUCER, accountRoleConfirmed: true })).toBe(
      'keep',
    );
  });

  it('keeps the draft when the call failed and the role is still unpicked: /role asks', () => {
    expect(failed({ accountRole: Roles.PRODUCER })).toBe('keep');
  });

  it('keeps the draft when the account already has the picked role', () => {
    expect(failed({ accountRoleConfirmed: true })).toBe('keep');
  });

  // A half-made row whose role was confirmed by an earlier attempt, and the
  // server would not (or could not) change it: the user enters as that role,
  // whose onboarding must not read a draft written for the other one.
  it.each([
    [Roles.TALENT, Roles.PRODUCER],
    [Roles.PRODUCER, Roles.TALENT],
  ] as const)('drops the draft when %s was picked and the account stays %s', (picked, account) => {
    expect(failed({ pickedRole: picked, accountRole: account, accountRoleConfirmed: true })).toBe(
      'clear',
    );
  });
});

describe('screens that need the email and the code', () => {
  it.each([
    [{ email: EMAIL, code: '123456' }, true],
    [{ email: EMAIL, code: '12345' }, false],
    [{ email: EMAIL }, false],
    [{ code: '123456' }, false],
    [{ email: 'not-an-email', code: '123456' }, false],
    [{}, false],
  ])('%j -> %s', (params, expected) => {
    expect(hasSignupTicket(params)).toBe(expected);
  });
});

describe('talent onboarding entry', () => {
  it('sends a new talent through categories first', () => {
    expect(talentOnboardingEntryRoute({ profileExists: false, categoryCount: 0 })).toBe(
      TALENT_FUNNEL_ROUTES.Cats,
    );
  });

  it('lets the wizard open once categories are picked, or a profile exists', () => {
    expect(talentOnboardingEntryRoute({ profileExists: false, categoryCount: 2 })).toBeNull();
    expect(talentOnboardingEntryRoute({ profileExists: true, categoryCount: 0 })).toBeNull();
  });

  it('orders the step bar: account, what you do, skills, profile', () => {
    expect(
      (['account', 'cats', 'skills', 'profile'] as const).map((key) => talentSignupStepIndex(key)),
    ).toEqual([0, 1, 2, 3]);
  });
});
