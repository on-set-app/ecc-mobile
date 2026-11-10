import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  ListGroup,
  ListRow,
  NativeHeader,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import {
  CONTENT_HIDDEN_BY_MODERATION_CODE,
  PROFILE_VISIBILITY_OPTIONS,
  canShareProfileLink,
  visibilityBodyKey,
  visibilityNeedsConfirm,
  visibilityTitleKey,
} from '@/src/lib/profile-visibility';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  IS_PUBLIC_PROFILE_WEB_LIVE,
  buildTalentProfileUrl,
  shareTalentProfile,
} from '@/src/lib/share-profile';
import { getOwnTalentProfile, updateTalentPrivacy } from '@/src/lib/talent-client';
import { LoadStateView } from '@/src/screens/privacy/LoadStateView';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ProfileVisibility } from '@/src/shared/enums';

// =============================================================================
// P-10 Share & visibility (talent).
// -----------------------------------------------------------------------------
// Who can see the profile, as an inset list with a checkmark on the current
// choice and one line on what each means. A tap saves at once (optimistic);
// a failed save puts the check back and says why in a toast. Hidden stops
// new applications, so it asks first and says what happens to the ones
// already sent (story AC, C-09 confirm).
//
// Share a link: the public web profile does not exist yet
// (IS_PUBLIC_PROFILE_WEB_LIVE = false in src/lib/share-profile.ts), so the
// share row stays out until it ships; when the flag flips it appears here
// for a PUBLIC profile only (any other value answers 404 to the link).
// =============================================================================

const CHECK_SIZE = 18;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: TalentPublicView };

function ShareVisibilityScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // What the check shows (optimistic) and what the server last confirmed.
  const [visibility, setVisibility] = useState<ProfileVisibility | null>(null);
  const confirmedRef = useRef<ProfileVisibility | null>(null);
  // Only the latest tap's answer may move the check; a refetch never
  // overwrites a save still in flight.
  const requestSeqRef = useRef(0);
  const savesInFlightRef = useRef(0);
  const hasLoadedRef = useRef(false);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      if (savesInFlightRef.current === 0) {
        confirmedRef.current = visibilityOf(profile);
        setVisibility(visibilityOf(profile));
      }
      setLoad({ status: 'ready', profile });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }) });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void fetchProfile();
    }, [fetchProfile]),
  );

  const save = useCallback(
    async (next: ProfileVisibility) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      savesInFlightRef.current += 1;
      setVisibility(next);
      try {
        const updated = await updateTalentPrivacy({ visibility: next });
        const saved = updated.visibility ?? next;
        confirmedRef.current = saved;
        if (requestSeqRef.current === seq) setVisibility(saved);
      } catch (err) {
        if (requestSeqRef.current === seq) setVisibility(confirmedRef.current);
        toast.showError(
          err instanceof ApiError && err.code === CONTENT_HIDDEN_BY_MODERATION_CODE
            ? t('visibility.errors.moderation')
            : apiErrorCopy(err, t, { fallbackKey: 'visibility.errors.save' }),
        );
      } finally {
        savesInFlightRef.current -= 1;
      }
    },
    [t, toast],
  );

  const onSelect = (next: ProfileVisibility) => {
    if (next === visibility) return;
    if (!visibilityNeedsConfirm(next, visibility)) {
      void save(next);
      return;
    }
    confirmSheet.show({
      title: t('visibility.hideConfirm.title'),
      message: t('visibility.hideConfirm.body'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('visibility.hideConfirm.cta'),
          variant: 'primary',
          onPress: () => void save(next),
        },
      ],
    });
  };

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('visibility.title')} />
        <LoadStateView
          errorMessage={load.status === 'error' ? load.message : null}
          onRetry={() => {
            setLoad({ status: 'loading' });
            void fetchProfile();
          }}
        />
      </View>
    );
  }

  const profile = load.profile;
  const onShare = () =>
    void shareTalentProfile(
      `${t('share.talentMessage', {
        name: isolate(profile.displayName),
        url: buildTalentProfileUrl(profile.id, profile.slug),
      })} — ${t('share.caption')}`,
    );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('visibility.title')} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          gap: space[8],
        }}
      >
        <ListGroup header={t('visibility.groupHeader')} footer={t('visibility.footer')}>
          {PROFILE_VISIBILITY_OPTIONS.map((option) => {
            const selected = option === visibility;
            const title = t(visibilityTitleKey(option));
            const body = t(visibilityBodyKey(option));
            return (
              <ListRow
                key={option}
                title={title}
                subtitle={body}
                chevron={false}
                onPress={() => onSelect(option)}
                trailing={selected ? <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} /> : undefined}
                accessibilityLabel={[title, body, selected ? t('visibility.selectedA11y') : null]
                  .filter(Boolean)
                  .join(', ')}
              />
            );
          })}
        </ListGroup>

        {canShareProfileLink(visibility, IS_PUBLIC_PROFILE_WEB_LIVE) ? (
          <ListGroup footer={t('visibility.shareFooter')}>
            <ListRow
              title={t('share.ownProfileCta')}
              tone="accent"
              chevron={false}
              accessibilityLabel={t('share.ownProfileA11y')}
              onPress={onShare}
            />
          </ListGroup>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Owner view's visibility; null when an older server does not send it. */
function visibilityOf(profile: TalentPublicView): ProfileVisibility | null {
  return profile.visibility ?? null;
}

export default withTalentRoute(ShareVisibilityScreen);
