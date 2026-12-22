import { motionAllowed, motionEffectsState, MotionEffectsStates } from './motion';

describe('motionAllowed', () => {
  it('runs only with the switch on and the system setting off', () => {
    expect(motionAllowed({ reduceMotion: false, motionEffects: true })).toBe(true);
    expect(motionAllowed({ reduceMotion: true, motionEffects: true })).toBe(false);
    expect(motionAllowed({ reduceMotion: false, motionEffects: false })).toBe(false);
    expect(motionAllowed({ reduceMotion: true, motionEffects: false })).toBe(false);
  });
});

describe('motionEffectsState', () => {
  it('says why motion is still', () => {
    expect(motionEffectsState({ reduceMotion: false, motionEffects: true })).toBe(MotionEffectsStates.On);
    expect(motionEffectsState({ reduceMotion: true, motionEffects: true })).toBe(
      MotionEffectsStates.SystemReduced,
    );
    expect(motionEffectsState({ reduceMotion: true, motionEffects: false })).toBe(MotionEffectsStates.Off);
    expect(motionEffectsState({ reduceMotion: false, motionEffects: false })).toBe(MotionEffectsStates.Off);
  });
});
