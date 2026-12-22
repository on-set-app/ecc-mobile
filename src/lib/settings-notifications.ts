// =============================================================================
// The Settings "Notifications" row's On / Off. Notifications reach the phone
// only when both the account's push switch (contract B8) and this device's
// permission allow them, so either one off reads Off. Each is null while it
// is unknown (not read yet, or no permission API: Expo Go, web); the other
// then decides, and with neither known the row shows no second line.
// =============================================================================

export function notificationsRowState(input: {
  accountPush: boolean | null;
  devicePush: boolean | null;
}): boolean | null {
  const { accountPush, devicePush } = input;
  if (accountPush === false || devicePush === false) return false;
  return accountPush ?? devicePush;
}
