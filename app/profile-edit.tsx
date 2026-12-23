import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  AvatarPicker,
  ListGroup,
  ListRow,
  ProgressBar,
  Text,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { availabilityDraft } from '@/src/lib/availability-form';
import { governorateLabel } from '@/src/lib/location-labels';
import { missingCardItems, PROFILE_EDIT_PAGES, type ProfileEditPageKey } from '@/src/lib/profile-edit-pages';
import { profileEditSectionRoute } from '@/src/lib/profile-edit-routes';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { getOwnTalentProfile } from '@/src/lib/talent-client';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import { valueLabelKey } from '@/src/lib/value-lists';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { viewGenderIdentity } from '@/src/shared/enums/value-mapping';

// =============================================================================
// Edit profile — one list, opened from My profile (and Settings).
// -----------------------------------------------------------------------------
//   1. The photo, with "Change photo" (it saves as soon as it uploads).
//   2. What is still missing ("2 things left"), the bar, and one row per
//      item, each opening the page that adds it; no card when nothing is.
//   3. Seven rows, each with its icon and what is filled in, each opening its
//      own page with its own Save (src/lib/profile-edit-pages.ts).
// Nothing on the list itself is saved, so it never asks before leaving.
// Back on the list (from a page, Manage media) the profile is read again.
//
// `?section=` (reminders, notices, an older build's links) opens the list
// with that page pushed over it, once (src/lib/profile-edit-routes.ts).
// =============================================================================

const PHOTO_SIZE = 104;
const BAR_HEIGHT = 5;
const LIST_SEPARATOR = ' · ';

type Load =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly profile: TalentPublicView };

/** The photos and videos on the profile (not the voice sample). */
function mediaCountOf(profile: TalentPublicView): number {
  return profile.media.filter((m) => m.kind !== 'AUDIO').length;
}

function joined(parts: readonly (string | null | undefined | false)[]): string {
  return parts.filter((part): part is string => typeof part === 'string' && part.length > 0).join(LIST_SEPARATOR);
}

function ProfileEditList() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const read = useCallback(
    (quiet: boolean) =>
      getOwnTalentProfile()
        .then((profile) => setLoad({ status: 'ready', profile }))
        .catch(async (err: unknown) => {
          if (err instanceof ApiError && err.status === 401) {
            await signOutToWelcome(router);
            return;
          }
          if (!quiet) setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }) });
        }),
    [router, t],
  );

  useEffect(() => {
    void read(false);
  }, [read]);
  // Read again on every return: the pages save while the list waits behind them.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      void read(true);
    }, [read]),
  );

  // A link to one page: that page over the list, once.
  const openedSection = useRef(false);
  useEffect(() => {
    if (openedSection.current) return;
    openedSection.current = true;
    const route = profileEditSectionRoute(section);
    if (route) router.push(route as never);
  }, [section, router]);

  const onBack = () => safeBack(router, '/(tabs)/me');
  const title = t('profile.editTitle');

  if (load.status !== 'ready') {
    return (
      <SettingsPage
        title={title}
        onBack={onBack}
        state={
          <SettingsPageState
            title={load.status === 'error' ? t('profile.errors.title') : undefined}
            message={load.status === 'error' ? load.message : null}
          />
        }
      />
    );
  }

  const { profile } = load;
  const missing = missingCardItems(profile);

  const summary = (key: ProfileEditPageKey): string => {
    const notYet = t('editProfile.summary.notYet');
    switch (key) {
      case 'media':
        return t('profile.media.rowSummary', { n: mediaCountOf(profile) });
      case 'basics': {
        const gender = viewGenderIdentity(profile);
        return (
          joined([
            profile.displayName,
            gender ? t(valueLabelKey('gender', gender)) : null,
            profile.governorate ? governorateLabel(profile.governorate, lang) : null,
          ]) || notYet
        );
      }
      case 'about': {
        const links = profile.socialLinks.length;
        return (
          joined([
            profile.bio && profile.bio.trim().length > 0 ? t('editProfile.summary.bio') : null,
            links > 0 ? t('editProfile.summary.links', { count: links }) : null,
          ]) || notYet
        );
      }
      case 'skills':
        return (
          joined([
            profile.skillsDetailed.length > 0
              ? t('editProfile.summary.skills', { count: profile.skillsDetailed.length })
              : null,
            profile.languages.length > 0 ? t('editProfile.summary.languages', { count: profile.languages.length }) : null,
            profile.dialects.length > 0 ? t('editProfile.summary.dialects', { count: profile.dialects.length }) : null,
          ]) || notYet
        );
      case 'look':
        return (
          joined([
            profile.heightCm != null ? t('profile.heightCm', { value: profile.heightCm }) : null,
            profile.weightKg != null ? t('editProfile.summary.weight', { value: profile.weightKg }) : null,
            profile.clothingSize ? `\u2066${profile.clothingSize}\u2069` : null,
          ]) || notYet
        );
      case 'work':
        return (
          joined([
            profile.categories.map((c) => talentCategoryLabel(t, c)).join(lang === 'ar' ? '، ' : ', '),
            profile.externalCredits.length > 0
              ? t('profile.external.count', { count: profile.externalCredits.length })
              : null,
          ]) || notYet
        );
      case 'availability': {
        const draft = availabilityDraft(profile);
        return (
          joined([
            draft.status ? t(valueLabelKey('availability', draft.status)) : null,
            draft.travel ? t(valueLabelKey('travel', draft.travel)) : null,
          ]) || notYet
        );
      }
    }
  };

  return (
    <SettingsPage title={title} onBack={onBack}>
      {/* The photo leads; it saves as soon as it uploads. */}
      <View style={{ alignItems: 'center', paddingTop: space[2] }}>
        <AvatarPicker
          name={profile.displayName || ' '}
          photoUrl={profile.primaryPhotoUrl}
          size={PHOTO_SIZE}
          caption={t('editProfile.changePhoto')}
          onUploaded={(asset) =>
            setLoad((prev) =>
              prev.status === 'ready' ? { status: 'ready', profile: { ...prev.profile, primaryPhotoUrl: asset.url } } : prev,
            )
          }
          onError={(message) => toast.showError(message)}
        />
      </View>

      {/* What is still missing: one row per item, each to its page. */}
      {missing.length > 0 ? (
        <ListGroup>
          <View style={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[3], gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
              <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
                {t('editProfile.missing.title', { count: missing.length })}
              </Text>
              <Text variant="headline" tone="accent" tabular>
                {t('profile.completePercent', { n: profile.completeness })}
              </Text>
            </View>
            <ProgressBar
              value={profile.completeness}
              max={100}
              height={BAR_HEIGHT}
              accessibilityLabel={t('profile.completePercent', { n: profile.completeness })}
            />
          </View>
          {missing.map((item) => (
            <ListRow key={item.key} title={t(item.titleKey)} onPress={() => router.push(item.route as never)} />
          ))}
        </ListGroup>
      ) : null}

      <ListGroup>
        {PROFILE_EDIT_PAGES.map((page) => (
          <ListRow
            key={page.key}
            icon={page.icon}
            title={t(page.titleKey)}
            subtitle={summary(page.key)}
            onPress={() => router.push(page.route as never)}
          />
        ))}
      </ListGroup>
    </SettingsPage>
  );
}

export default withTalentRoute(ProfileEditList);
