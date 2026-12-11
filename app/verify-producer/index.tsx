import { withProducerRoute } from '@/src/lib/route-guard';
import { VerificationStatusScreen } from '@/src/screens/verification/VerificationStatusScreen';

// /verify-producer — the producer's verification checks, status first. The
// submit form is ./submit. Server notices deep-link here; never rename.
function VerifyProducerStatusRoute() {
  return <VerificationStatusScreen audience="producer" />;
}

export default withProducerRoute(VerifyProducerStatusRoute);
