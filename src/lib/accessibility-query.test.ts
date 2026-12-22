import { readAccessibilitySetting } from './accessibility-query';

describe('readAccessibilitySetting', () => {
  it('answers off when the platform has no such reader (web)', async () => {
    const web: { isReduceMotionEnabled?: () => Promise<boolean> } = {};
    await expect(readAccessibilitySetting(web, 'isReduceTransparencyEnabled' as never)).resolves.toBe(false);
  });

  it('answers off when the reader throws', async () => {
    const broken = {
      isDarkerSystemColorsEnabled: () => {
        throw new Error('not here');
      },
    };
    await expect(readAccessibilitySetting(broken, 'isDarkerSystemColorsEnabled')).resolves.toBe(false);
  });

  it('calls the native reader at once, on its own object', async () => {
    const calls: unknown[] = [];
    const native = {
      on: true,
      isReduceTransparencyEnabled(this: { on: boolean }) {
        calls.push(this);
        return Promise.resolve(this.on);
      },
    };
    const answer = readAccessibilitySetting(native, 'isReduceTransparencyEnabled');
    expect(calls).toEqual([native]);
    await expect(answer).resolves.toBe(true);
  });
});
