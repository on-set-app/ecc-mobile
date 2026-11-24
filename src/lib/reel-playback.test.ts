import {
  REEL_PLAYBACK,
  formatElapsed,
  formatPlaybackClock,
  formatPlaybackTotal,
  progressFraction,
  resolveDurationSeconds,
  scrubFraction,
  seekByStep,
  shouldSeekDuringScrub,
  timeAtFraction,
} from './reel-playback';

describe('formatPlaybackClock', () => {
  it('formats whole seconds as m:ss', () => {
    expect(formatPlaybackClock(0)).toBe('0:00');
    expect(formatPlaybackClock(7)).toBe('0:07');
    expect(formatPlaybackClock(42)).toBe('0:42');
    expect(formatPlaybackClock(60)).toBe('1:00');
    expect(formatPlaybackClock(125)).toBe('2:05');
  });

  it('floors, so the clock never shows a second that has not played yet', () => {
    expect(formatPlaybackClock(0.9)).toBe('0:00');
    expect(formatPlaybackClock(41.99)).toBe('0:41');
  });

  it('treats negative, NaN and infinite values as zero', () => {
    expect(formatPlaybackClock(-3)).toBe('0:00');
    expect(formatPlaybackClock(Number.NaN)).toBe('0:00');
    expect(formatPlaybackClock(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('formatPlaybackTotal', () => {
  it('rounds to the nearest second, matching the duration on the poster tile', () => {
    expect(formatPlaybackTotal(42.4)).toBe('0:42');
    expect(formatPlaybackTotal(42.5)).toBe('0:43');
    expect(formatPlaybackTotal(59.6)).toBe('1:00');
  });

  it('treats unusable values as zero', () => {
    expect(formatPlaybackTotal(Number.NaN)).toBe('0:00');
    expect(formatPlaybackTotal(-1)).toBe('0:00');
  });
});

describe('formatElapsed', () => {
  it('shows the floored clock while playing', () => {
    expect(formatElapsed(12.7, 42.6, false)).toBe('0:12');
  });

  it('shows the total at the end, so the two labels agree', () => {
    expect(formatElapsed(42.6, 42.6, true)).toBe('0:43');
    expect(formatElapsed(42.58, 42.6, false)).toBe('0:43');
  });
});

describe('resolveDurationSeconds', () => {
  it('prefers the duration the player reports', () => {
    expect(resolveDurationSeconds(41.2, 40_000)).toBe(41.2);
  });

  it('falls back to the stored length before the metadata loads', () => {
    expect(resolveDurationSeconds(0, 40_000)).toBe(40);
    expect(resolveDurationSeconds(Number.NaN, 12_500)).toBe(12.5);
  });

  it('is zero when neither is known', () => {
    expect(resolveDurationSeconds(0, null)).toBe(0);
  });
});

describe('progressFraction', () => {
  it('is the share of the video played', () => {
    expect(progressFraction(15, 60)).toBe(0.25);
  });

  it('clamps to 0..1', () => {
    expect(progressFraction(-1, 60)).toBe(0);
    expect(progressFraction(70, 60)).toBe(1);
  });

  it('is zero when the duration is unknown', () => {
    expect(progressFraction(5, 0)).toBe(0);
    expect(progressFraction(5, Number.NaN)).toBe(0);
  });
});

describe('scrubFraction', () => {
  it('reads left to right in English', () => {
    expect(scrubFraction(50, 200, false)).toBe(0.25);
  });

  it('reads right to left in Arabic, where the bar fills from the right', () => {
    expect(scrubFraction(50, 200, true)).toBe(0.75);
  });

  it('clamps a finger dragged past either end', () => {
    expect(scrubFraction(-20, 200, false)).toBe(0);
    expect(scrubFraction(260, 200, false)).toBe(1);
    expect(scrubFraction(-20, 200, true)).toBe(1);
    expect(scrubFraction(260, 200, true)).toBe(0);
  });

  it('is zero before the track has been measured', () => {
    expect(scrubFraction(10, 0, false)).toBe(0);
  });
});

describe('timeAtFraction', () => {
  it('maps a fraction of the track to seconds', () => {
    expect(timeAtFraction(0.5, 42)).toBe(21);
  });

  it('clamps out-of-range fractions and unknown durations', () => {
    expect(timeAtFraction(1.4, 42)).toBe(42);
    expect(timeAtFraction(-0.2, 42)).toBe(0);
    expect(timeAtFraction(0.5, Number.NaN)).toBe(0);
  });
});

describe('seekByStep', () => {
  it('moves by the step in either direction', () => {
    expect(seekByStep(10, 42, REEL_PLAYBACK.A11Y_SEEK_STEP_S)).toBe(15);
    expect(seekByStep(10, 42, -REEL_PLAYBACK.A11Y_SEEK_STEP_S)).toBe(5);
  });

  it('stops at the start and the end', () => {
    expect(seekByStep(2, 42, -5)).toBe(0);
    expect(seekByStep(40, 42, 5)).toBe(42);
  });
});

describe('shouldSeekDuringScrub', () => {
  it('seeks on the first move of a scrub', () => {
    expect(shouldSeekDuringScrub(null, 1_000)).toBe(true);
  });

  it('throttles seeks to one per interval', () => {
    const interval = REEL_PLAYBACK.SCRUB_SEEK_INTERVAL_MS;
    expect(shouldSeekDuringScrub(1_000, 1_000 + interval - 1)).toBe(false);
    expect(shouldSeekDuringScrub(1_000, 1_000 + interval)).toBe(true);
  });
});
