import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { Button, ListGroup, ListRow, SheetHeader, Stack, Text, useToast } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { formatMonthYear } from '@/src/lib/date-format';
import {
  currentIntroId,
  introVideoChange,
  introVideoOptions,
  type IntroVideoOption,
} from '@/src/lib/intro-video-pick';
import { clearIntroVideo, listMedia, setIntroVideo } from '@/src/lib/media-client';
import { PROFILE_GALLERY_ROUTE } from '@/src/lib/profile-edit-routes';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { formatDuration } from '@/src/screens/talent-profile/MediaBadges';

// =============================================================================
// Introduction video (Overview tab): pick one of the talent's own library
// videos, or none (src/lib/intro-video-pick.ts). No in-app recording: with
// no videos yet, the screen sends the talent to the gallery to add one.
// Save makes one request (POST or DELETE /media/:id/intro) and goes back.
// =============================================================================

const BACK_FALLBACK = '/(tabs)';
const POSTER_WIDTH = 48;
const POSTER_HEIGHT = 64;
const CHECK_SIZE = 18;

type Load =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly options: IntroVideoOption[]; readonly current: string | null };

export function IntroVideoEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [chosen, setChosen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listMedia()
      .then((media) => {
        if (cancelled) return;
        const options = introVideoOptions(media);
        const current = currentIntroId(options);
        setChosen(current);
        setLoad({ status: 'ready', options, current });
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'profile.gallery.loadFailed' }) });
      });
    return () => {
      cancelled = true;
    };
  }, [router, t]);

  const back = () => safeBack(router, BACK_FALLBACK);

  const onSave = async () => {
    if (load.status !== 'ready' || saving) return;
    const change = introVideoChange(load.current, chosen);
    if (change === null) {
      back();
      return;
    }
    setSaving(true);
    try {
      if (change.kind === 'set') await setIntroVideo(change.id);
      else await clearIntroVideo(change.id);
      toast.showSuccess(t('profile.saveSuccess'));
      back();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'profile.editors.introVideo.saveFailed' }));
    } finally {
      setSaving(false);
    }
  };

  const check = <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SheetHeader
        title={t('profile.intro.title')}
        leftAction={{ label: t('common.cancel'), onPress: back }}
        rightAction={
          load.status === 'ready' && load.options.length > 0
            ? { label: t('profile.saveShort'), emphasized: true, busy: saving, disabled: saving, onPress: () => void onSave() }
            : undefined
        }
      />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
        </View>
      ) : load.status === 'error' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={back} />
          </Stack>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: space[4], paddingBottom: space[16] }}
        >
          <Stack gap={5}>
            <Text variant="callout" tone="secondary">
              {t('profile.editors.introVideo.intro')}
            </Text>
            {load.options.length === 0 ? (
              <Stack gap={3}>
                <Text variant="callout">{t('profile.editors.introVideo.empty')}</Text>
                <Button
                  label={t('profile.editors.introVideo.openGallery')}
                  variant="tinted"
                  size="md"
                  fullWidth
                  onPress={() => router.replace(PROFILE_GALLERY_ROUTE as never)}
                />
              </Stack>
            ) : (
              <ListGroup>
                <ListRow
                  key="none"
                  title={t('profile.editors.introVideo.none')}
                  selected={chosen === null}
                  trailing={chosen === null ? check : undefined}
                  chevron={false}
                  onPress={() => setChosen(null)}
                />
                {load.options.map((option) => {
                  const title = option.durationMs !== null
                    ? t('profile.editors.introVideo.video', { duration: formatDuration(option.durationMs) })
                    : t('profile.gallery.videoTileA11y');
                  const subtitle = [
                    t('profile.editors.introVideo.added', { month: formatMonthYear(option.createdAt, lang) }),
                    option.isShowreel ? t('profile.editors.introVideo.showreelNote') : null,
                  ]
                    .filter(Boolean)
                    .join('\n');
                  const selected = chosen === option.id;
                  return (
                    <ListRow
                      key={option.id}
                      title={title}
                      subtitle={subtitle}
                      selected={selected}
                      leading={
                        <View
                          style={{
                            width: POSTER_WIDTH,
                            height: POSTER_HEIGHT,
                            borderRadius: radius.md,
                            overflow: 'hidden',
                            backgroundColor: theme.chip,
                          }}
                        >
                          {option.posterUrl ? (
                            <Image
                              source={{ uri: option.posterUrl }}
                              style={{ width: '100%', height: '100%' }}
                              contentFit="cover"
                              accessible={false}
                            />
                          ) : null}
                        </View>
                      }
                      trailing={selected ? check : undefined}
                      chevron={false}
                      onPress={() => setChosen(option.id)}
                    />
                  );
                })}
              </ListGroup>
            )}
          </Stack>
        </ScrollView>
      )}
    </View>
  );
}
