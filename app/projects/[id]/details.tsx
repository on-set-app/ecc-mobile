import { withProducerRoute } from '@/src/lib/route-guard';
import { ProjectOverview } from '@/src/screens/projects/ProjectOverview';

// Project details: the read view, roles, deadline and address, client links
// and description of a project that opens on its board. Pushed from the
// board's "…" menu (simplification step 4).
function ProjectDetailsScreen() {
  return <ProjectOverview />;
}

export default withProducerRoute(ProjectDetailsScreen);
