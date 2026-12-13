import { withProducerRoute } from '@/src/lib/route-guard';
import { IdentityCaptureScreen } from '@/src/screens/verification/IdentityCaptureScreen';

// /verify-producer/identity — an individual producer's Didit capture flow,
// opened from the checklist when the identity config says
// `producerIdMethod: "DIDIT"`. The upload form (./submit) is the fallback.
function VerifyProducerIdentityRoute() {
  return <IdentityCaptureScreen audience="producer" />;
}

export default withProducerRoute(VerifyProducerIdentityRoute);
