// Mock AsyncStorage with an in-memory map. The real implementation requires
// the native module which isn't available in the node test environment.
// Variable name MUST start with `mock` so jest.mock's hoist-allow-list
// permits the closure reference (Jest's safety check otherwise rejects).
const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStorage.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      mockStorage.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      mockStorage.delete(k);
    }),
  },
}));

import { Roles } from '../shared/enums';

import { clearPrelaunchRole, getPrelaunchRole, setPrelaunchRole } from './prelaunchRole';

describe('prelaunchRole store', () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  it('returns null when nothing has been stored', async () => {
    expect(await getPrelaunchRole()).toBeNull();
  });

  it('persists and reads back TALENT', async () => {
    await setPrelaunchRole(Roles.TALENT);
    expect(await getPrelaunchRole()).toBe(Roles.TALENT);
  });

  it('persists and reads back PRODUCER', async () => {
    await setPrelaunchRole(Roles.PRODUCER);
    expect(await getPrelaunchRole()).toBe(Roles.PRODUCER);
  });

  it('silently drops ADMIN and unknown values (input guard)', async () => {
    // ADMIN is a backend-only role that should never reach this client path.
    // The store's responsibility is to refuse it without throwing — so the
    // pre-launch landing page never accidentally routes an admin into the
    // talent or producer onboarding chute.
    await setPrelaunchRole('ADMIN' as never);
    expect(await getPrelaunchRole()).toBeNull();

    await setPrelaunchRole('GUEST' as never);
    expect(await getPrelaunchRole()).toBeNull();
  });

  it('clears the stored role', async () => {
    await setPrelaunchRole(Roles.TALENT);
    await clearPrelaunchRole();
    expect(await getPrelaunchRole()).toBeNull();
  });

  it('handles raw garbage from storage by returning null', async () => {
    // Simulate a corrupted or migrated value that doesn't match either enum.
    mockStorage.set('ecc.prelaunch.role', 'TALENT_LEGACY');
    expect(await getPrelaunchRole()).toBeNull();
  });
});
