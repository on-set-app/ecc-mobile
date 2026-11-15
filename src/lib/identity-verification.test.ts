import { TurboModuleRegistry } from 'react-native';
import { startVerification, VerificationStatus } from '@didit-protocol/sdk-react-native';
import { isNativeVerificationAvailable, openIdentityVerification } from './identity-verification.native';
import * as web from './identity-verification';

jest.mock('react-native', () => ({ TurboModuleRegistry: { get: jest.fn() } }));
jest.mock('@didit-protocol/sdk-react-native', () => ({ startVerification: jest.fn(), VerificationStatus: { Approved: 'Approved' } }));

const launch = jest.mocked(startVerification);
const nativeModule = jest.mocked(TurboModuleRegistry.get);

beforeEach(() => {
  jest.clearAllMocks();
  nativeModule.mockReturnValue({});
});

it.each(['en', 'ar'] as const)('opens the backend session in %s and never returns a client approval', async (language) => {
  launch.mockResolvedValue({ type: 'completed', session: { sessionId: 'session', status: VerificationStatus.Approved } });
  await expect(openIdentityVerification('private-token', language)).resolves.toBeUndefined();
  expect(launch).toHaveBeenCalledWith('private-token', {
    languageCode: language, loggingEnabled: false, showCloseButton: true,
    showExitConfirmation: true, closeOnComplete: true,
  });
});

it('lets the user cancel without showing a failure', async () => {
  launch.mockResolvedValue({ type: 'cancelled' });
  await expect(openIdentityVerification('private-token', 'ar')).resolves.toBeUndefined();
});

it('replaces provider failure details with a generic error', async () => {
  launch.mockResolvedValue({ type: 'failed', error: { type: 'unknown', message: 'private provider details' } });
  await expect(openIdentityVerification('private-token', 'en')).rejects.toThrow('Identity verification could not be completed.');
});

it('does not launch a session without a token', async () => {
  await expect(openIdentityVerification('', 'en')).rejects.toThrow('unavailable');
  expect(launch).not.toHaveBeenCalled();
});

it('keeps older native builds and Expo Go usable without the SDK', async () => {
  nativeModule.mockReturnValue(null);
  expect(isNativeVerificationAvailable()).toBe(false);
  await expect(openIdentityVerification('private-token', 'ar')).rejects.toThrow('unavailable');
  expect(launch).not.toHaveBeenCalled();
});

it('does not launch the native SDK on web', async () => {
  expect(web.isNativeVerificationAvailable()).toBe(false);
  await expect(web.openIdentityVerification('private-token', 'en')).rejects.toThrow('ON-SET mobile app');
  expect(launch).not.toHaveBeenCalled();
});
