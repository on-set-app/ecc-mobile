import { withProducerRoute } from '@/src/lib/route-guard';
import { ProjectTeamScreen } from '@/src/screens/project-team/ProjectTeamScreen';

// /projects/[id]/team — the project's owner and members, and the owner's
// invitations (src/screens/project-team). Producer only.
export default withProducerRoute(ProjectTeamScreen);
