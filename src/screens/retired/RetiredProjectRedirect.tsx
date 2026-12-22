import { Redirect, useLocalSearchParams } from 'expo-router';

import {
  retiredProjectPageLanding,
  type RetiredProjectPage,
} from '@/src/lib/retired-project-routes';

// =============================================================================
// RetiredProjectRedirect — what a retired project page renders now.
// -----------------------------------------------------------------------------
// Project settings, the Roles list and Dates & location were folded into the
// project page and its one Edit project form (src/lib/retired-project-routes.ts).
// Their routes stay only so old links open where the job is done now,
// instead of +not-found. The landing has its own producer guard.
// =============================================================================

export function RetiredProjectRedirect({ page }: { page: RetiredProjectPage }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const href = id ? retiredProjectPageLanding(id, page) : '/(tabs)/projects';
  return <Redirect href={href as never} />;
}
