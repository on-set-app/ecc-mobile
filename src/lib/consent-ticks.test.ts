import { ConsentTickKindValues, type ConsentTickKind } from '../shared/constants/consents';
import {
  CONSENT_TICKS_FOR,
  allTicked,
  consentTickCopyKey,
  isConsentRefusal,
  tickedConsents,
  toggleTick,
} from './consent-ticks';

const APPLY = CONSENT_TICKS_FOR.apply;
const none: ReadonlySet<ConsentTickKind> = new Set();

describe('consent ticks', () => {
  it('asks each action for its own ticks', () => {
    expect(CONSENT_TICKS_FOR.apply).toEqual(['APPLY_AVAILABLE_FOR_DATES', 'APPLY_SHARE_PROFILE']);
    expect(CONSENT_TICKS_FOR.projectSubmit).toEqual(['PROJECT_LEGITIMATE_CASTING']);
    expect(CONSENT_TICKS_FOR.offer).toEqual(['OFFER_NO_PAYMENTS_OR_CONTRACTS']);
    expect(CONSENT_TICKS_FOR.report).toEqual(['REPORT_GOOD_FAITH']);
    expect(CONSENT_TICKS_FOR.plan).toEqual(['PLAN_CONFIRMATION']);
    const asked = Object.values(CONSENT_TICKS_FOR).flat();
    expect([...asked].sort()).toEqual([...ConsentTickKindValues].sort());
  });

  it('keys the wording by kind and version, the current version by default', () => {
    expect(consentTickCopyKey('REPORT_GOOD_FAITH')).toBe('consents.ticks.REPORT_GOOD_FAITH.2026-12-21');
    expect(consentTickCopyKey('REPORT_GOOD_FAITH', '2027-01-01')).toBe(
      'consents.ticks.REPORT_GOOD_FAITH.2027-01-01',
    );
  });

  it('waits for every tick the action asks for', () => {
    const one = toggleTick(none, 'APPLY_AVAILABLE_FOR_DATES');
    expect(allTicked(APPLY, none)).toBe(false);
    expect(allTicked(APPLY, one)).toBe(false);
    expect(allTicked(APPLY, toggleTick(one, 'APPLY_SHARE_PROFILE'))).toBe(true);
    expect(allTicked(APPLY, toggleTick(one, 'APPLY_AVAILABLE_FOR_DATES'))).toBe(false);
  });

  it('never changes the set it was given', () => {
    const one = toggleTick(none, 'REPORT_GOOD_FAITH');
    expect(none.size).toBe(0);
    expect(one.has('REPORT_GOOD_FAITH')).toBe(true);
  });

  it('sends only the ticked ones, in order, at the current version, and nothing when none is ticked', () => {
    expect(tickedConsents(APPLY, none)).toBeUndefined();
    const both = new Set<ConsentTickKind>(['APPLY_SHARE_PROFILE', 'APPLY_AVAILABLE_FOR_DATES']);
    expect(tickedConsents(APPLY, both)).toEqual([
      { kind: 'APPLY_AVAILABLE_FOR_DATES', version: '2026-12-21' },
      { kind: 'APPLY_SHARE_PROFILE', version: '2026-12-21' },
    ]);
    expect(tickedConsents(APPLY, new Set<ConsentTickKind>(['APPLY_SHARE_PROFILE']))).toEqual([
      { kind: 'APPLY_SHARE_PROFILE', version: '2026-12-21' },
    ]);
    // A tick outside the action's list is never sent with it.
    expect(tickedConsents(APPLY, new Set<ConsentTickKind>(['REPORT_GOOD_FAITH']))).toBeUndefined();
  });

  it('knows the two tick refusals', () => {
    expect(isConsentRefusal({ code: 'CONSENT_KIND_NOT_ALLOWED' })).toBe(true);
    expect(isConsentRefusal({ code: 'CONSENT_VERSION_UNKNOWN' })).toBe(true);
    expect(isConsentRefusal({ code: 'VALIDATION_FAILED' })).toBe(false);
    expect(isConsentRefusal(null)).toBe(false);
  });
});
