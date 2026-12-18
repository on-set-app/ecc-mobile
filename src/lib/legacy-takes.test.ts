import { LEGACY_TAKES_DIR_NAME, removeLegacyTakes, type LegacyTakesDir } from './legacy-takes';

function fakeDir(exists: boolean, deleteImpl: () => void = () => undefined): LegacyTakesDir & { delete: jest.Mock } {
  return { exists, delete: jest.fn(deleteImpl) };
}

describe('removeLegacyTakes', () => {
  it('is the folder the old take store wrote', () => {
    expect(LEGACY_TAKES_DIR_NAME).toBe('takes');
  });

  it('deletes the folder when it exists', () => {
    const dir = fakeDir(true);
    expect(removeLegacyTakes(() => dir)).toBe(true);
    expect(dir.delete).toHaveBeenCalledTimes(1);
  });

  it('leaves a missing folder alone', () => {
    const dir = fakeDir(false);
    expect(removeLegacyTakes(() => dir)).toBe(false);
    expect(dir.delete).not.toHaveBeenCalled();
  });

  it('never throws when the delete fails', () => {
    const dir = fakeDir(true, () => {
      throw new Error('EBUSY');
    });
    expect(() => removeLegacyTakes(() => dir)).not.toThrow();
    expect(removeLegacyTakes(() => dir)).toBe(false);
  });

  it('never throws when the folder cannot be opened', () => {
    expect(
      removeLegacyTakes(() => {
        throw new Error('no document directory');
      }),
    ).toBe(false);
  });
});
