import { withProducerRoute } from '@/src/lib/route-guard';
import { ProjectInvitesScreen } from '@/src/screens/project-team/ProjectInvitesScreen';

// /project-invites — the invited producer's project invitations, the
// PROJECT_TEAM_INVITE notice's actionRoute (src/screens/project-team).
export default withProducerRoute(ProjectInvitesScreen);
