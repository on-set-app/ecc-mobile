import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  ListGroup,
  ListRow,
  NativeHeader,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import {
  CONTENT_HIDDEN_BY_MODERATION_CODE,
  canShareProfileLink,
  isAgeLocked,
  isLegacyHidden,
  privacyPatchOf,
  privacyPrefsOf,
  type PrivacyPrefs,
  visibilityBodyKey,
  visibilityTitleKey,
} from '@/src/lib/profile-visibility';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  IS_PUBLIC_PROFILE_WEB_LIVE,
  buildTalentProfileUrl,
  shareTalentProfile,
} from '@/src/lib/share-profile';
import { getOwnTalentProfile, updateTalentPrivacy } from '@/src/lib/talent-client';
import { knowsValueLists, offeredValues } from '@/src/lib/value-lists';
import { LoadStateView } from '@/src/screens/privacy/LoadStateView';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ProfileVisibility } from '@/src/shared/enums';
import { coerceProfileVisibility, legacyProfileVisibility } from '@/src/shared/enums/value-mapping';

// =============================================================================
// P-10 Share & visibility (talent).
// -----------------------------------------------------------------------------
// Who can see the profile, as an inset list with a checkmark on the current
// choice and one line on what each means (UX phase B3a: Public, Verified
// producers only, Hidden). A tap saves at once (optimistic); a failed save
// puts the check back and says why in a toast. Hidden no longer stops
// applying, so it saves like the others. A server before B3a is offered
// Public and Hidden, and Hidden is sent as its APPLICATIONS_ONLY
// (value-mapping.ts). Where such a server still stores the old HIDDEN
// (applying off), the Hidden row says so, and tapping it sends
// APPLICATIONS_ONLY, which keeps the profile out of search with applying on.
//
// What producers see: "Hide my age" and "Show governorate only" switches,
// saved on toggle the same way (optimistic, put back on failure). A minor's
// age is hidden by the server anyway, so that switch shows on and locked.
// The group stays out when the server does not send the settings yet.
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
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // What the check shows (optimistic) and what the server last confirmed.
  const [visibility, setVisibility] = useState<ProfileVisibility | null>(null);
  // The stored value is the old HIDDEN on a server before B3a (isLegacyHidden).
  const [legacyHidden, setLegacyHidden] = useState(false);
  const confirmedRef = useRef<ProfileVisibility | null>(null);
  // Only the latest tap's answer may move the check; a refetch never
  // overwrites a save still in flight.
  const requestSeqRef = useRef(0);
  const savesInFlightRef = useRef(0);
  const hasLoadedRef = useRef(false);
  // The two switches: shown state, last confirmed, latest-tap guard.
  const [prefs, setPrefs] = useState<PrivacyPrefs | null>(null);
  const confirmedPrefsRef = useRef<PrivacyPrefs | null>(null);
  const prefsSeqRef = useRef(0);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      if (savesInFlightRef.current === 0) {
        confirmedRef.current = visibilityOf(profile);
        setVisibility(visibilityOf(profile));
        setLegacyHidden(isLegacyHidden(profile, knowsValueLists(profile)));
        confirmedPrefsRef.current = privacyPrefsOf(profile);
        setPrefs(privacyPrefsOf(profile));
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

  const knowsNewLists = load.status === 'ready' && knowsValueLists(load.profile);
  const save = useCallback(
    async (next: ProfileVisibility) => {
      const sent = knowsNewLists ? next : legacyProfileVisibility(next);
      if (sent === null) return;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      savesInFlightRef.current += 1;
      setVisibility(next);
      try {
        const updated = await updateTalentPrivacy({ visibility: sent });
        const saved = coerceProfileVisibility(updated.visibility) ?? next;
        confirmedRef.current = saved;
        if (requestSeqRef.current === seq) {
          setVisibility(saved);
          setLegacyHidden(isLegacyHidden(updated, knowsNewLists));
        }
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
    [knowsNewLists, t, toast],
  );

  const savePrefs = useCallback(
    async (change: Partial<PrivacyPrefs>) => {
      const seq = prefsSeqRef.current + 1;
      prefsSeqRef.current = seq;
      savesInFlightRef.current += 1;
      setPrefs((prev) => (prev ? { ...prev, ...change } : prev));
      try {
        const updated = await updateTalentPrivacy(privacyPatchOf(change));
        const saved = privacyPrefsOf(updated);
        if (saved) confirmedPrefsRef.current = saved;
        if (prefsSeqRef.current === seq && saved) setPrefs(saved);
      } catch (err) {
        if (prefsSeqRef.current === seq) setPrefs(confirmedPrefsRef.current);
        toast.showError(
          err instanceof ApiError && err.code === CONTENT_HIDDEN_BY_MODERATION_CODE
            ? t('visibility.errors.moderation')
            : apiErrorCopy(err, t, { fallbackKey: 'visibility.errors.savePrivacy' }),
        );
      } finally {
        savesInFlightRef.current -= 1;
      }
    },
    [t, toast],
  );

  const onSelect = (next: ProfileVisibility) => {
    if (next !== visibility || (next === 'HIDDEN' && legacyHidden)) void save(next);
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
  const ageLocked = isAgeLocked(profile);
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
        <WithPageIllustration kind="dressing-screen">
          <ListGroup header={t('visibility.groupHeader')} footer={t('visibility.footer')}>
            {offeredValues('visibility', knowsNewLists).map((option) => {
              const selected = option === visibility;
              const title = t(visibilityTitleKey(option));
              const body = t(visibilityBodyKey(option, legacyHidden));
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
        </WithPageIllustration>

        {prefs ? (
          <ListGroup header={t('visibility.seeGroupHeader')}>
            <PrivacySwitchRow
              title={t('visibility.hideAge.title')}
              hint={t(ageLocked ? 'visibility.hideAge.minorBody' : 'visibility.hideAge.body')}
              value={ageLocked || prefs.hideAge}
              disabled={ageLocked}
              onValueChange={(next) => void savePrefs({ hideAge: next })}
            />
            <PrivacySwitchRow
              title={t('visibility.governorateOnly.title')}
              hint={t('visibility.governorateOnly.body')}
              value={prefs.governorateOnly}
              onValueChange={(next) => void savePrefs({ governorateOnly: next })}
            />
          </ListGroup>
        ) : null}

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

/** Owner view's visibility, old values read as new; null when an older server does not send it. */
function visibilityOf(profile: TalentPublicView): ProfileVisibility | null {
  return coerceProfileVisibility(profile.visibility);
}

export default withTalentRoute(ShareVisibilityScreen);
