import { withTalentRoute } from '@/src/lib/route-guard';
import { VerificationStatusScreen } from '@/src/screens/verification/VerificationStatusScreen';

// /verify-identity — the talent's identity checks, status first. The Didit
// capture flow is ./start. Server notices deep-link here; never rename.
function VerifyIdentityStatusRoute() {
  return <VerificationStatusScreen audience="talent" />;
}

export default withTalentRoute(VerifyIdentityStatusRoute);
