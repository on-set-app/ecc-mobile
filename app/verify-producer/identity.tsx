import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { checklistActionParam, producerIdentityRoute } from '@/src/lib/identity-capture';
import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { VERIFY_IDENTITY_ACTION_PARAM, VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { IdentityCaptureScreen } from '@/src/screens/verification/IdentityCaptureScreen';

// /verify-producer/identity — an individual producer's Didit capture flow,
// opened from the checklist when the identity config says
// `producerIdMethod: "DIDIT"`. The upload form (./submit) is the fallback.
// `?action=` is the checklist action (add / resubmit / renew) that opened it.
//
// A company account has no personal ID to capture: it is sent to the status
// page. The decision is producerIdentityRoute (src/lib/identity-capture).
function VerifyProducerIdentityRoute() {
  const theme = useTheme();
  const params = useLocalSearchParams<Partial<Record<typeof VERIFY_IDENTITY_ACTION_PARAM, string>>>();
  const [route, setRoute] = useState<'checking' | 'capture' | 'status'>('checking');

  useEffect(() => {
    let active = true;
    void getOwnProducerProfile()
      .catch(() => null)
      .then((profile) => {
        if (active) setRoute(producerIdentityRoute(profile));
      });
    return () => {
      active = false;
    };
  }, []);

  if (route === 'checking') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (route === 'status') return <Redirect href={VERIFY_PRODUCER_ROUTE as never} />;
  return (
    <IdentityCaptureScreen
      audience="producer"
      action={checklistActionParam(params[VERIFY_IDENTITY_ACTION_PARAM])}
    />
  );
}

export default withProducerRoute(VerifyProducerIdentityRoute);
