import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isolate } from '@/src/lib/bidi';
import { canShareProfileLink } from '@/src/lib/profile-visibility';
import {
  IS_PUBLIC_PROFILE_WEB_LIVE,
  buildTalentProfileUrl,
  shareTalentProfile,
} from '@/src/lib/share-profile';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { coerceProfileVisibility } from '@/src/shared/enums/value-mapping';

// =============================================================================
// The Settings "Share my profile" row (talent): the system share sheet with
// the link to the no-signup web profile. Null, so the row stays out, while
// that page is not live (IS_PUBLIC_PROFILE_WEB_LIVE) and for a profile that
// is not PUBLIC (any other value answers 404 to the link). Nothing is read
// while the page is off.
// =============================================================================

export function useShareOwnProfile(enabled: boolean): (() => void) | null {
  const { t } = useTranslation();
  const live = enabled && IS_PUBLIC_PROFILE_WEB_LIVE;
  const [profile, setProfile] = useState<TalentPublicView | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!live) return undefined;
      let cancelled = false;
      getOwnTalentProfile()
        .then((value) => {
          if (!cancelled) setProfile(value);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [live]),
  );

  if (!live || !profile) return null;
  if (!canShareProfileLink(coerceProfileVisibility(profile.visibility), IS_PUBLIC_PROFILE_WEB_LIVE)) return null;
  return () =>
    void shareTalentProfile(
      // Slug URL when backfilled (on-set.app/p/{slug}); id URL otherwise. The
      // caption sells the no-signup web page.
      `${t('share.talentMessage', {
        name: isolate(profile.displayName),
        url: buildTalentProfileUrl(profile.id, profile.slug),
      })} — ${t('share.caption')}`,
    );
}
