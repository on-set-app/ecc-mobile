import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { inviteLinkAction } from '@/src/lib/referral-invite';
import { setPendingInvite } from '@/src/store/referral';
import { useSession } from '@/src/store/session';

// =============================================================================
// Invite link (referral contract §1): `onset://i/<code>` and, once universal
// links ship, `https://on-set.app/i/<code>`. No screen of its own: a
// signed-out visitor's code is kept on the device to pre-fill the Referral
// code field on the talent's sign-up form; someone already signed in just
// gets the app. Either way the root gate decides where they land.
// =============================================================================

export default function InviteLinkRoute() {
  const theme = useTheme();
  const { code } = useLocalSearchParams<{ code?: string | string[] }>();
  const session = useSession();
  const action = inviteLinkAction({ rawCode: code, sessionStatus: session.status });
  const [stored, setStored] = useState(false);

  const storeCode = action.kind === 'open' ? action.storeCode : null;
  const ready = action.kind === 'open';
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void (storeCode ? setPendingInvite(storeCode) : Promise.resolve()).then(() => {
      if (!cancelled) setStored(true);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, storeCode]);

  if (action.kind === 'wait' || !stored) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  return <Redirect href={action.href as never} />;
}
