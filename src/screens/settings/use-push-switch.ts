import { useFocusEffect } from 'expo-router';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/src/design/components';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { getNotificationSettings, updateNotificationSettings } from '@/src/lib/notification-client';
import { createPushSwitch, type PushSwitchState } from '@/src/lib/push-switch';

// =============================================================================
// The Settings Notifications switch (src/lib/push-switch.ts), read on every
// focus. A refused change goes back with a toast: the suspended line for
// ACCOUNT_SUSPENDED, else what went wrong.
// =============================================================================

export function usePushSwitch(): { state: PushSwitchState; change: (pushEnabled: boolean) => void } {
  const { t } = useTranslation();
  const toast = useToast();
  const [pushSwitch] = useState(() =>
    createPushSwitch({ read: getNotificationSettings, write: updateNotificationSettings }),
  );
  const state = useSyncExternalStore(pushSwitch.subscribe, pushSwitch.getState, pushSwitch.getState);

  useFocusEffect(
    useCallback(() => {
      void pushSwitch.refresh();
    }, [pushSwitch]),
  );

  const change = (pushEnabled: boolean) => {
    void pushSwitch.change(pushEnabled).then((result) => {
      if (!result.ok) toast.showServerError(apiErrorCopy(result.error, t, { fallbackKey: 'settings.errors.push' }));
    });
  };

  return { state, change };
}
