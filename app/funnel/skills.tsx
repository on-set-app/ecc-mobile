import { Redirect } from 'expo-router';

import { RETIRED_TALENT_SETUP_REDIRECTS } from '@/src/lib/setup-flow';

// Retired: skills are no longer part of sign-up; they are added from the
// profile. A stored link, or a sign-up left here in an older build, opens
// the setup, which picks the right step itself (src/lib/setup-flow.ts).
export default function RetiredSkillsRoute() {
  return <Redirect href={RETIRED_TALENT_SETUP_REDIRECTS['/funnel/skills'] as never} />;
}
