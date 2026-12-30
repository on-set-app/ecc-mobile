import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ListGroup, ListRow, Stack, Text, useConfirmSheet } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { formatMonthYear } from '@/src/lib/date-format';
import { currentIntroId, introVideoChange, introVideoOptions } from '@/src/lib/intro-video-pick';
import { clearIntroVideo, listMedia, setIntroVideo } from '@/src/lib/media-client';
import { PROFILE_GALLERY_ROUTE } from '@/src/lib/profile-edit-routes';
import type { MediaAssetView } from '@/src/shared/dto/media';
import { formatDuration } from '@/src/screens/talent-profile/MediaBadges';

import { PROFILE_SAVE_ANCHOR, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// Introduction video (Overview tab): pick one of the talent's own library
// videos, or none (src/lib/intro-video-pick.ts). No in-app recording: with
// no videos yet, the screen sends the talent to the gallery to add one.
// Runs on the field-editor shell (loaded from GET /media instead of the
// profile), so Cancel and the swipe-down ask before dropping a change.
// Save makes one request (POST or DELETE /media/:id/intro) and goes back.
// Choosing the showreel asks first: the server takes it off the showreel
// and promotes no other video.
// =============================================================================

const POSTER_WIDTH = 48;
const POSTER_HEIGHT = 64;
const CHECK_SIZE = 18;

interface IntroDraft {
  readonly chosen: string | null;
}

export function IntroVideoEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const router = useRouter();
  const confirmSheet = useConfirmSheet();
  const editor = useProfileFieldEditor<IntroDraft, MediaAssetView[]>(
    (media) => ({ chosen: currentIntroId(introVideoOptions(media)) }),
    { loader: listMedia, loadErrorKey: 'profile.gallery.loadFailed' },
  );
  const options = editor.load.status === 'ready' ? introVideoOptions(editor.load.profile) : [];

  const onSave = () => {
    if (editor.draft === null) return;
    const change = introVideoChange(currentIntroId(options), editor.draft.chosen);
    if (change === null) {
      editor.cancel();
      return;
    }
    const write = () => editor.submit(
      () => (change.kind === 'set' ? setIntroVideo(change.id) : clearIntroVideo(change.id)),
      { fallbackKey: 'profile.editors.introVideo.saveFailed' },
    );
    const fromShowreel = change.kind === 'set' && options.some((option) => option.id === change.id && option.isShowreel);
    if (!fromShowreel) {
      void write();
      return;
    }
    confirmSheet.show({
      anchor: PROFILE_SAVE_ANCHOR,
      title: t('profile.editors.introVideo.fromShowreelTitle'),
      message: t('profile.editors.introVideo.fromShowreelBody'),
      cancelLabel: t('common.cancel'),
      actions: [{ label: t('profile.editors.introVideo.fromShowreelConfirm'), variant: 'primary', onPress: () => void write() }],
    });
  };

  const check = <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} />;
  const choose = (chosen: string | null) => editor.setDraft(() => ({ chosen }));

  return (
    <ProfileFieldEditorFrame
      title={t('profile.intro.title')}
      editor={editor}
      onSave={onSave}
      canSave={options.length > 0}
      intro={t('profile.editors.introVideo.intro')}
    >
      {({ chosen }) =>
        options.length === 0 ? (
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
              onPress={() => choose(null)}
            />
            {options.map((option) => {
              const title =
                option.durationMs !== null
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
                  onPress={() => choose(option.id)}
                />
              );
            })}
          </ListGroup>
        )
      }
    </ProfileFieldEditorFrame>
  );
}
