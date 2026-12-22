import { useTranslation } from 'react-i18next';

import type { TabBarItem } from '@/src/design/components/TabBar';
import {
  PRODUCER_TAB_ROUTES,
  TabBarLabelsByRole,
  TALENT_TAB_ROUTES,
} from '@/src/lib/tab-bar-layout';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// useTabBarItems — the signed-in role's bar, in bar order, with its labels.
// Shared by the tab navigator (app/(tabs)/_layout.tsx) and the pushed screens
// that keep the bar (NavScreenTabBar), so both draw the same tabs.
// =============================================================================

export type TabBarRole = 'talent' | 'producer';

export function useTabBarItems(): { role: TabBarRole; items: readonly TabBarItem[] } {
  const { t } = useTranslation();
  const session = useSession();
  const role: TabBarRole =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER ? 'producer' : 'talent';
  const routes = role === 'producer' ? PRODUCER_TAB_ROUTES : TALENT_TAB_ROUTES;
  const items = routes.map((route, i) => {
    const key = TabBarLabelsByRole[role][i];
    return { route, label: t(key), accessibilityLabel: t(key) };
  });
  return { role, items };
}
