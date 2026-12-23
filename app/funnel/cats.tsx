import { Redirect } from 'expo-router';

import { RETIRED_TALENT_SETUP_REDIRECTS } from '@/src/lib/setup-flow';

// Retired: "What do you do?" is the talent setup's second step now. A stored
// link, or a sign-up left here in an older build, opens the setup, which
// picks the right step itself (src/lib/setup-flow.ts).
export default function RetiredCategoriesRoute() {
  return <Redirect href={RETIRED_TALENT_SETUP_REDIRECTS['/funnel/cats'] as never} />;
}
