import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { isolate } from '../../lib/bidi';
import { MIN_TOUCH_TARGET, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';
import { VerifiedMark } from './VerifiedMark';

// =============================================================================
// ProducerLine — "[logo] Company name ✓", the producer under a project.
// -----------------------------------------------------------------------------
// The logo shows only when the producer uploaded one (ProducerPublicView
// .logoUrl). Feeds that do not carry the logo (discovery cards) pass none and
// get the name alone: no placeholder disc, which would read as a broken image.
// With `onPress` the line is a link to the producer's profile, with a 44pt
// hit area.
// =============================================================================

const LOGO_SIZES = { sm: 18, md: 22 } as const;
const VERIFIED_SIZES = { sm: 14, md: 16 } as const;

export interface ProducerLineProps {
  readonly name: string;
  /** Written before the name ("Beit El Ezz · Nile Frame"), e.g. the project title. */
  readonly context?: string;
  readonly verified: boolean;
  readonly logoUrl?: string | null;
  readonly size?: keyof typeof LOGO_SIZES;
  /** Ink (md, the page header) or secondary (sm, inside a card). */
  readonly tone?: 'primary' | 'secondary';
  readonly onPress?: () => void;
}

export function ProducerLine({
  name,
  context,
  verified,
  logoUrl,
  size = 'sm',
  tone = 'secondary',
  onPress,
}: ProducerLineProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const logo = LOGO_SIZES[size];

  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}>
      {logoUrl ? (
        <Image
          source={{ uri: logoUrl }}
          style={{ width: logo, height: logo, borderRadius: logo / 2, backgroundColor: theme.chip }}
          contentFit="cover"
          cachePolicy="memory-disk"
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : null}
      <Text
        variant={size === 'md' ? 'subhead' : 'footnote'}
        tone={tone}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {context ? `${isolate(context)} · ${isolate(name)}` : name}
      </Text>
      {verified ? (
        <VerifiedMark size={VERIFIED_SIZES[size]} label={t('explore.verified')} />
      ) : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={t('profile.openProducerProfile', {
        defaultValue: 'View {{company}}',
        company: name,
      })}
      hitSlop={{ top: space[2], bottom: space[2] }}
      style={{ minHeight: MIN_TOUCH_TARGET - space[4], justifyContent: 'center', alignSelf: 'flex-start' }}
    >
      {body}
    </Pressable>
  );
}
