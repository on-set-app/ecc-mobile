import { motionAllowed } from './motion';

describe('motionAllowed', () => {
  it('follows only the system Reduce Motion setting', () => {
    expect(motionAllowed({ reduceMotion: false })).toBe(true);
    expect(motionAllowed({ reduceMotion: true })).toBe(false);
  });
});
