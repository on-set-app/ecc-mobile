import { Redirect } from 'expo-router';

import { PRIVACY_ROUTE } from '@/src/lib/notice-route';

// Retired: Share & visibility was folded into Privacy & security, where who
// can see the profile and what producers see are saved now. Old links
// (stored notices, an open stack from an older build) open /privacy
// (src/lib/notice-route.ts), which handles any role.
export default function RetiredShareVisibility() {
  return <Redirect href={PRIVACY_ROUTE as never} />;
}
