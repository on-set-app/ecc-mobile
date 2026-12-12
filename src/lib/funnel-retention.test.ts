import { shouldKeepFunnelAfterVerify } from './funnel-retention';

describe('shouldKeepFunnelAfterVerify', () => {
  it('keeps the funnel for a talent signup — onboarding still needs it', () => {
    expect(shouldKeepFunnelAfterVerify({ mode: 'signup', acct: 'adult' })).toBe(true);
  });

  it('drops it on a plain login', () => {
    expect(shouldKeepFunnelAfterVerify({ mode: undefined, acct: 'adult' })).toBe(false);
  });

  it('drops it for a producer signup — producer onboarding never reads it', () => {
    expect(shouldKeepFunnelAfterVerify({ mode: 'signup', acct: 'agent' })).toBe(false);
  });
});
