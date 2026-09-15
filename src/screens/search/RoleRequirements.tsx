import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { rangeSeparator } from '@/src/i18n/glyphs';
import { deadlineStateOf } from '@/src/lib/discover-chips';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';
import { locationLabel } from '@/src/lib/location-labels';

// =============================================================================
// RoleRequirements (ON-SET Phase 7) — the key/value table on role detail.
// -----------------------------------------------------------------------------
// Answers the questions a talent asks in the order they ask them: who are
// you looking for, when is it, what does it pay, when do applications
// close, how many are you casting.
//
// A row with nothing to say is omitted rather than rendered with a dash.
// "Shoot dates: —" reads as a fact about the project ("they haven't decided")
// when it is really a fact about our form ("nobody filled it in").
//
// ⚠️ There is deliberately no payment-terms row ("paid within 14 days").
// Money on this platform moves off-platform: we cannot verify the promise
// and cannot enforce it, and rendering it in our chrome would lend it our
// credibility. Same discipline as the Phase 6 gate on paidOnTimePct.
// =============================================================================

export interface RoleRequirementsProps {
  readonly role: DiscoverRoleView;
  readonly lang: 'en' | 'ar';
}

export function RoleRequirements({ role, lang }: RoleRequirementsProps) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const project = role.project;
  const deadline = deadlineStateOf(project.applyDeadline);

  const spec = [
    t(`projects.role.categoryOptions.${role.category}`, {
      defaultValue: role.category,
    }),
    role.gender
      ? t(`projects.role.genderOptions.${role.gender}`, { defaultValue: role.gender })
      : null,
    role.ageMin !== null || role.ageMax !== null
      ? formatAgeRange(role.ageMin, role.ageMax, lang, t)
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const rows: Array<{ label: string; value: string; urgent?: boolean }> = [];

  if (spec) rows.push({ label: t('roles.req.lookingFor'), value: spec });

  rows.push({
    label: t('roles.req.location'),
    value: locationLabel(project.city, project.governorate, lang),
  });

  const shoot = formatDateRange(project.shootStart, project.shootEnd, lang);
  if (shoot) rows.push({ label: t('roles.req.shootWindow'), value: shoot });

  rows.push({
    label: t('roles.req.compensation'),
    value:
      role.payStatus === 'PAID' && role.payAmountEgp !== null
        ? `${new Intl.NumberFormat(lang === 'ar' ? AR_INTL_LOCALE : 'en-EG', {
            style: 'currency',
            currency: 'EGP',
            maximumFractionDigits: 0,
          }).format(role.payAmountEgp)} · ${t('roles.req.perPerson')}`
        : t(`projects.role.payStatus.${role.payStatus}`, {
            defaultValue: role.payStatus,
          }),
  });

  if (project.applyDeadline && deadline) {
    rows.push({
      label: t('roles.req.applyBefore'),
      value: deadline.expired
        ? t('search.deadline.closing')
        : `${formatDate(project.applyDeadline, lang)} · ${t(
            'search.deadline.daysLeft',
            { count: deadline.days },
          )}`,
      urgent: deadline.urgent || deadline.expired,
    });
  }

  rows.push({
    label: t('roles.req.slots'),
    value: t('roles.req.slotsCount', { count: role.headcount }),
  });

  return (
    <Surface padding={5} radiusKey="lg" variant="outlined">
      <Stack gap={4}>
        <Text
          variant="caption"
          tone="tertiary"
          weight="600"
          style={{ letterSpacing: 0.6 }}
        >
          {t('roles.req.title').toUpperCase()}
        </Text>
        <Stack gap={0}>
          {rows.map((row, index) => (
            <View
              key={row.label}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: space[4],
                paddingVertical: space[3],
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <Text
                variant="caption"
                tone="secondary"
                style={{ width: 108, flexShrink: 0 }}
              >
                {row.label}
              </Text>
              <Text
                variant="body"
                tone={row.urgent ? 'accent' : 'primary'}
                weight={row.urgent ? '600' : '400'}
                style={{ flex: 1 }}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </Stack>
      </Stack>
    </Surface>
  );
}

function formatAgeRange(
  min: number | null,
  max: number | null,
  lang: 'en' | 'ar',
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  const arrow = rangeSeparator(lang);
  if (min !== null && max !== null) return `${min}${arrow}${max}`;
  if (min !== null) return t('roles.req.ageFrom', { age: min });
  return t('roles.req.ageUpTo', { age: max });
}

function formatDate(iso: string, lang: 'en' | 'ar'): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateRange(
  start: string | null,
  end: string | null,
  lang: 'en' | 'ar',
): string | null {
  const arrow = rangeSeparator(lang);
  if (start && end) return `${formatDate(start, lang)} ${arrow} ${formatDate(end, lang)}`;
  if (start) return `${formatDate(start, lang)} ${arrow}`;
  if (end) return `${arrow} ${formatDate(end, lang)}`;
  return null;
}
