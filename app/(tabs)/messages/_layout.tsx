import { TabRootStack } from '@/src/design/components';

// The tab's own stack: its root gets the platform bar, the compact title
// (the search field and filters stay pinned above the list).
export default function TabLayout() {
  return <TabRootStack title="compact" />;
}
