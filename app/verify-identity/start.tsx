import { withTalentRoute } from '@/src/lib/route-guard';
import { IdentityCaptureScreen } from '@/src/screens/verification/IdentityCaptureScreen';

// /verify-identity/start — the talent's Didit capture flow (document + selfie).
function VerifyIdentityScreen() {
  return <IdentityCaptureScreen audience="talent" />;
}

export default withTalentRoute(VerifyIdentityScreen);
