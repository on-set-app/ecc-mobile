import { Redirect, useLocalSearchParams } from 'expo-router';

import { parseBoardView } from '@/src/lib/project-board';
import { withProducerRoute } from '@/src/lib/route-guard';

// =============================================================================
// /projects/[id]/applications — folded into the project board (simplification
// step 4). Kept as a redirect so stored notification routes and old links
// still land: on the board, on the same role, with the segment its `folder`
// named preselected (to_review → New, shortlist → Shortlist, booked →
// Booked, no → Not this time).
// =============================================================================

function ApplicationsRedirect() {
  const params = useLocalSearchParams<{ id: string; roleId?: string; folder?: string }>();
  return (
    <Redirect
      href={
        {
          pathname: '/projects/[id]',
          params: {
            id: params.id,
            segment: parseBoardView(params.folder),
            ...(params.roleId ? { roleId: params.roleId } : {}),
          },
        } as never
      }
    />
  );
}

export default withProducerRoute(ApplicationsRedirect);
