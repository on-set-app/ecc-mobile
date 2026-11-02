import { shouldKeepFunnelAfterVerify } from './funnel-retention';

describe('shouldKeepFunnelAfterVerify', () => {
  it('keeps the funnel for a brand-new talent signup — onboarding still needs it', () => {
    expect(
      shouldKeepFunnelAfterVerify({ mode: 'signup', isNewAccount: true, acct: 'adult' }),
    ).toBe(true);
  });

  it('keeps it when the server does not say whether the account is new', () => {
    expect(
      shouldKeepFunnelAfterVerify({ mode: 'signup', isNewAccount: undefined, acct: 'adult' }),
    ).toBe(true);
  });

  it('drops it when the signup landed on an existing account', () => {
    expect(
      shouldKeepFunnelAfterVerify({ mode: 'signup', isNewAccount: false, acct: 'adult' }),
    ).toBe(false);
  });

  it('drops it on a plain login', () => {
    expect(
      shouldKeepFunnelAfterVerify({ mode: undefined, isNewAccount: true, acct: 'adult' }),
    ).toBe(false);
  });

  it('drops it for a producer signup — producer onboarding never reads it', () => {
    expect(
      shouldKeepFunnelAfterVerify({ mode: 'signup', isNewAccount: true, acct: 'agent' }),
    ).toBe(false);
  });
});
