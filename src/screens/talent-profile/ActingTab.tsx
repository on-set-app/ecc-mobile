import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DisclosureChevron, ListGroup, ListRow, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { formatMonthYear } from '@/src/lib/date-format';
import {
  ProfileSections,
  showreelOf,
  type ProfileMode,
  type ProfileSection as SectionId,
  type ProfileViewInput,
} from '@/src/lib/profile-view-model';
import { CREDITS_PREVIEW_LIMIT, CreditRow } from '@/src/screens/CreditRow';
import type { CreditView } from '@/src/shared/dto/credits';
import type { MediaAssetView } from '@/src/shared/dto/media';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { ExternalCreditRow } from './ExternalCreditRow';
import { formatDuration, PlayGlyph } from './MediaBadges';
import { EmptyPrompt, ProfileSection } from './ProfileBlocks';
import { PROFILE_EDIT_ROUTE, PROFILE_GALLERY_ROUTE, TALENT_CREDITS_ROUTE } from './profile-routes';

// =============================================================================
// Acting tab (ProfileActing board), with today's data: the showreel row and
// the credits (ON-SET work tagged, then self-reported work). The ready card
// (n of 4), Playing age and Training join when the contract sends
// readiness.acting, playingAgeMin/Max and training.
// The two sections are exported as ActingSection: a talent without an Acting
// tab gets them on Overview instead.
// =============================================================================

const THUMB_WIDTH = 112;
const THUMB_HEIGHT = 64;
const PLAY_SIZE = 30;

interface Props {
  readonly profile: TalentPublicView;
  readonly input: ProfileViewInput;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
  readonly credits?: { readonly items: readonly CreditView[]; readonly total: number };
  readonly onOpenShowreel: () => void;
}

export function ActingTab({ sections, ...rest }: Props) {
  return (
    <View style={{ gap: space[6] }}>
      {sections.map((section) => (
        <ActingSection key={section} section={section} {...rest} />
      ))}
    </View>
  );
}

type ActingSectionProps = Omit<Props, 'sections'> & { readonly section: SectionId };

/** The Showreel or Credits section (null for any other id). */
export function ActingSection({ section, profile, input, mode, credits, onOpenShowreel }: ActingSectionProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const owner = mode === 'owner';
  const showreel = showreelOf(input);

  const render = (): ReactNode => {
    switch (section) {
      case ProfileSections.Showreel: {
        const title = t('profile.showreel.label');
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={
              owner && showreel
                ? {
                    onPress: () => router.push(PROFILE_GALLERY_ROUTE as never),
                    accessibilityLabel: t('profile.editSectionA11y', { section: title }),
                  }
                : undefined
            }
          >
            {showreel ? (
              <ShowreelCard asset={showreel} onOpen={onOpenShowreel} />
            ) : (
              <EmptyPrompt
                message={t('profile.empty.showreel')}
                actionLabel={t('profile.next.showreel')}
                onPress={() => router.push(PROFILE_GALLERY_ROUTE as never)}
              />
            )}
          </ProfileSection>
        );
      }
      case ProfileSections.Credits: {
        const title = t('profile.credits.title');
        const onSet = credits?.items ?? [];
        const total = credits?.total ?? 0;
        const external = profile.externalCredits;
        const empty = onSet.length === 0 && external.length === 0;
        // Still loading the ON-SET work (the owner's quiet fetch): no
        // "nothing yet" prompt that flips to a list a moment later.
        if (empty && credits === undefined) return null;
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={
              owner && !empty
                ? {
                    onPress: () => router.push(PROFILE_EDIT_ROUTE as never),
                    accessibilityLabel: t('profile.editSectionA11y', { section: title }),
                  }
                : undefined
            }
          >
            {empty ? (
              <EmptyPrompt
                message={t('profile.empty.credits')}
                actionLabel={t('profile.external.add')}
                onPress={() => router.push(PROFILE_EDIT_ROUTE as never)}
              />
            ) : (
              <ListGroup footer={external.length > 0 ? t('profile.external.footer') : undefined}>
                {onSet.slice(0, CREDITS_PREVIEW_LIMIT).map((credit) => (
                  <CreditRow key={credit.bookingId} credit={credit} tagged />
                ))}
                {total > CREDITS_PREVIEW_LIMIT ? (
                  <ListRow
                    key="all"
                    title={t('profile.credits.showAll', { count: total })}
                    tone="accent"
                    accessibilityLabel={t('profile.credits.showAllA11y', { count: total })}
                    onPress={() =>
                      router.push({ pathname: TALENT_CREDITS_ROUTE, params: { id: profile.id } } as never)
                    }
                  />
                ) : null}
                {external.map((credit) => (
                  <ExternalCreditRow key={credit.id} credit={credit} />
                ))}
              </ListGroup>
            )}
          </ProfileSection>
        );
      }
      default:
        return null;
    }
  };

  return render();
}

/** The showreel: poster, play mark, "1:58 · Uploaded Oct 2026". */
function ShowreelCard({ asset, onOpen }: { readonly asset: MediaAssetView; readonly onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const subtitle = [
    asset.durationMs !== null ? formatDuration(asset.durationMs) : null,
    t('profile.showreel.uploaded', { month: formatMonthYear(asset.createdAt, lang) }),
  ]
    .filter(Boolean)
    .join(' · ');
  const title = t('profile.showreel.label');
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      accessibilityHint={t('profile.showreel.playHint')}
      style={({ pressed }) => ({
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
        borderRadius: radius.lg,
        padding: space[2],
        paddingEnd: space[4],
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
      })}
    >
      <View
        style={{
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {asset.thumbUrl ? (
          <Image
            source={{ uri: asset.thumbUrl }}
            style={{ position: 'absolute', width: '100%', height: '100%' }}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : null}
        <PlayGlyph size={PLAY_SIZE} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {subtitle}
        </Text>
      </View>
      <DisclosureChevron />
    </Pressable>
  );
}
