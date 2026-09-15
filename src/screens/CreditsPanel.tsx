import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DrillInIcon, Stack, Surface, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { CreditView } from '@/src/shared/dto/credits';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// =============================================================================
// CreditsPanel — talent's verified work history.
// -----------------------------------------------------------------------------
// Each row is one COMPLETED booking projected onto the talent's profile.
// Replaces the Sprint 8 ratings/reviews surface — instead of "4.8 ★ (12)"
// we list the actual gigs ("Crossroads · Lead · Phoenix Pictures · May 2026").
// =============================================================================

const PANEL_LIMIT = 5;

export interface CreditsPanelProps {
  talentId: string;
  credits: CreditView[];
  total: number;
}

export function CreditsPanel({ talentId, credits, total }: CreditsPanelProps) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const showAll = total > PANEL_LIMIT;

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'space-between',
          }}
        >
          <Text variant="h3" tone="primary" weight="600">
            {t('profile.credits.title', { defaultValue: 'Credits' })}
          </Text>
          {total > 0 ? (
            <Text variant="caption" tone="tertiary">
              {t('profile.credits.totalCount', {
                defaultValue: '{{count}}',
                count: total,
              })}
            </Text>
          ) : null}
        </View>

        {credits.length === 0 ? (
          <Text variant="body" tone="secondary">
            {t('profile.credits.empty', {
              defaultValue: 'No credits yet — first ON-SET booking will appear here.',
            })}
          </Text>
        ) : (
          <Stack gap={3}>
            {credits.map((credit, index) => (
              <CreditRow
                key={credit.bookingId}
                credit={credit}
                lang={lang}
                isLast={index === credits.length - 1}
              />
            ))}
          </Stack>
        )}

        {showAll ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/profiles/talent/[id]/credits',
                params: { id: talentId },
              } as never)
            }
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('profile.credits.showAllA11y', {
              defaultValue: 'Show all credits',
              count: total,
            })}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: space[2],
            }}
          >
            <Text variant="label" tone="accent" weight="600">
              {t('profile.credits.showAll', {
                defaultValue: 'Show all {{count}}',
                count: total,
              })}
            </Text>
            <DrillInIcon direction="forward" size={18} tone="accent" />
          </Pressable>
        ) : null}
      </Stack>
    </Surface>
  );
}

// -----------------------------------------------------------------------------

function CreditRow({
  credit,
  lang,
  isLast,
}: {
  credit: CreditView;
  lang: 'en' | 'ar';
  isLast: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const meta = [
    credit.roleTitle,
    credit.producerCompanyName,
    t(`projects.types.${credit.projectType}`, {
      defaultValue: credit.projectType,
    }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={{
        // No bottom border on the last row; CreditsPanel adds its own padding.
        paddingBottom: isLast ? 0 : space[3],
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: theme.border,
        gap: 4,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: space[3],
        }}
      >
        <Text
          variant="caption"
          tone="primary"
          weight="600"
          numberOfLines={1}
          style={{ letterSpacing: 0.6, flex: 1 }}
        >
          {credit.projectTitle.toUpperCase()}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {formatMonthYear(credit.completedAt, lang)}
        </Text>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[2],
          flexWrap: 'wrap',
        }}
      >
        <Text variant="body" tone="secondary" numberOfLines={2} style={{ flex: 1 }}>
          {meta}
        </Text>
        {credit.producerVerified ? (
          <Tag
            label={t('explore.verified', { defaultValue: 'Verified' })}
            tone="success"
            size="sm"
          />
        ) : null}
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------

function formatMonthYear(iso: string, lang: 'en' | 'ar'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    month: 'short',
    year: 'numeric',
  });
}
