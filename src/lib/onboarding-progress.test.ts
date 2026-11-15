import {
  EMPTY_BASICS_DRAFT,
  initialTalentOnboardingStep,
  parseProgress,
  serialiseProgress,
} from './onboarding-progress';

const STEPS = 3;

describe('parseProgress', () => {
  it('round-trips what the wizard saved', () => {
    const progress = {
      step: 1,
      basics: {
        dob: '1995-04-02',
        gender: 'FEMALE',
        governorate: 'Aswan',
        typedName: 'Salma',
        heightCm: '168',
        weightKg: '',
        phone: '01012345678',
      },
    };
    expect(parseProgress(serialiseProgress(progress), STEPS)).toEqual(progress);
  });

  it('returns null when there is nothing saved', () => {
    expect(parseProgress(null, STEPS)).toBeNull();
    expect(parseProgress('', STEPS)).toBeNull();
  });

  it('returns null rather than trusting a shape it does not recognise', () => {
    // Stored JSON survives app upgrades, so it can be two versions old.
    expect(parseProgress('not json', STEPS)).toBeNull();
    expect(parseProgress('"a string"', STEPS)).toBeNull();
    expect(parseProgress('[1,2,3]', STEPS)).toBeNull();
    expect(parseProgress('{"basics":{}}', STEPS)).toBeNull();
    expect(parseProgress('{"step":"1"}', STEPS)).toBeNull();
  });

  it('clamps a step that no longer exists to the last one', () => {
    // A build that drops a step must not strand a returning user on an
    // index past the end — and must not send them back to a form they
    // already filled in either.
    expect(parseProgress('{"step":9}', STEPS)?.step).toBe(STEPS - 1);
    expect(parseProgress('{"step":-4}', STEPS)?.step).toBe(0);
    expect(parseProgress('{"step":1.8}', STEPS)?.step).toBe(1);
  });

  it('fills in a missing or half-written basics draft', () => {
    expect(parseProgress('{"step":0}', STEPS)?.basics).toEqual(EMPTY_BASICS_DRAFT);
    expect(parseProgress('{"step":0,"basics":{"dob":123,"gender":""}}', STEPS)?.basics).toEqual(
      EMPTY_BASICS_DRAFT,
    );
  });

  it('reads a draft saved before the phone field existed', () => {
    const old = '{"step":0,"basics":{"dob":"1995-04-02","gender":"MALE","governorate":"Cairo","typedName":"","heightCm":"","weightKg":""}}';
    expect(parseProgress(old, STEPS)?.basics.phone).toBe('');
  });
});


describe('initialTalentOnboardingStep', () => {
  it.each([0, 1, 2])('requires Basics for a missing profile even with saved step %s', (step) => {
    expect(initialTalentOnboardingStep(false, { step, basics: EMPTY_BASICS_DRAFT })).toBe(0);
  });
  it('resumes optional steps only after the server confirms the profile exists', () => {
    expect(initialTalentOnboardingStep(true, null)).toBe(1);
    expect(initialTalentOnboardingStep(true, { step: 2, basics: EMPTY_BASICS_DRAFT })).toBe(2);
  });
});
