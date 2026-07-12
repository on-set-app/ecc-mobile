import type {
  RegisterDeviceInput,
  RegisterDeviceResult,
  RevokeDeviceResult,
} from '../shared/dto/device';
import { apiRequest } from './api';

// =============================================================================
// Device push token client SDK (Sprint 7).
// -----------------------------------------------------------------------------
// Mobile registers an Expo push token after the user grants notification
// permission. Re-registration is idempotent. Sign-out should call revoke
// to mark the token dead so the user's previous account doesn't keep
// receiving pushes on this device.
// =============================================================================

export function registerPushToken(
  input: RegisterDeviceInput,
): Promise<RegisterDeviceResult> {
  return apiRequest<RegisterDeviceResult>('/me/devices', {
    method: 'POST',
    body: input,
  });
}

export function revokePushToken(token: string): Promise<RevokeDeviceResult> {
  return apiRequest<RevokeDeviceResult>(
    `/me/devices/${encodeURIComponent(token)}`,
    { method: 'DELETE' },
  );
}
