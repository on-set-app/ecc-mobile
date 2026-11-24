import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow, Text } from '@/src/design/components';
import { isSelfBlocked, toConflictBadge } from '@/src/lib/conflict';
import { deadlineStateOf } from '@/src/lib/discover-chips';
import { isolate, numberRange } from '@/src/lib/bidi';
import { formatDay } from '@/src/lib/date-format';
import { lookSummaryParts } from '@/src/lib/role-look';
import { formatSpan } from '@/src/screens/schedule/day-date';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// RoleRequirements — the secondary facts on role detail (ON-SET 2, T-06).
// -----------------------------------------------------------------------------
// An inset grouped list: label leading, value trailing, hairlines, no glyphs.
// The deciding facts (fee · dates · city) are NOT here: role detail says them
// once, in one line under the title. This list holds what follows: who they
// are looking for, the look they asked for (height / weight, production round
// 2, decision 14), when applications close, how many people, and whether the
// shoot fits the talent's calendar.
//
// A row with nothing to say is omitted rather than rendered with a dash.
// "Shoot dates: —" reads as a fact about the project when it is really a fact
// about our form.
//
// ⚠️ There is deliberately no payment-terms row ("paid within 14 days").
// Money on this platform moves off-platform: we cannot verify the promise
// and cannot enforce it, and rendering it in our chrome would lend it our
// credibility.
// =============================================================================

export interface RoleRequirementsProps {
  readonly role: DiscoverRoleView;
  readonly lang: 'en' | 'ar';
  /** Opens the calendar when the shoot clashes with something. */
  readonly onOpenCalendar?: () => void;
}

export function RoleRequirements({ role, lang, onOpenCalendar }: RoleRequirementsProps) {
  const { t } = useTranslation();
  const project = role.project;
  const deadline = deadlineStateOf(project.applyDeadline);

  const spec = [
    t(`projects.role.categoryOptions.${role.category}`, { defaultValue: role.category }),
    role.gender
      ? t(`projects.role.genderOptions.${role.gender}`, { defaultValue: role.gender })
      : null,
    role.ageMin !== null || role.ageMax !== null
      ? formatAgeRange(role.ageMin, role.ageMax, t)
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // "170–185 cm · up to 85 kg" — omitted when the role sets neither.
  const look = lookSummaryParts(role, t).join(' · ');

  const closes =
    project.applyDeadline && deadline
      ? deadline.expired
        ? t('search.deadline.closing')
        : formatDay(project.applyDeadline, lang)
      : null;

  return (
    <ListGroup>
      {spec ? <ListRow kind="fact" title={t('roles.req.lookingFor')} value={spec} /> : null}
      {look ? <ListRow kind="fact" title={t('roles.req.look')} value={look} /> : null}
      {closes ? <ListRow kind="fact" title={t('roles.req.applyBefore')} value={closes} /> : null}
      <ListRow
        kind="fact"
        title={t('roles.req.slots')}
        value={t('roles.req.slotsCount', { count: role.headcount })}
      />
      {role.conflict ? (
        <CalendarRow role={role} lang={lang} onOpenCalendar={onOpenCalendar} />
      ) : null}
    </ListGroup>
  );
}

/**
 * "Your calendar" as one fact row (replaces the standalone chip). Rendered
 * only when the server ran a check — `conflict` is null for a caller with no
 * talent profile, and a row there would answer a question nobody asked.
 */
function CalendarRow({
  role,
  lang,
  onOpenCalendar,
}: {
  role: DiscoverRoleView;
  lang: 'en' | 'ar';
  onOpenCalendar?: () => void;
}) {
  const { t } = useTranslation();
  const badge = toConflictBadge(role.conflict);
  const title = t('roles.detail.yourCalendar');

  // Green is only Booked and Verified: a free calendar is a plain value.
  if (badge.tone === 'clear') {
    return <ListRow kind="fact" title={title} value={t('roles.detail.calendarFree')} />;
  }

  if (badge.tone === 'unchecked') {
    return <ListRow kind="fact" title={title} value={t('schedule.conflict.unchecked')} />;
  }

  const primary = badge.primary;
  const label = !primary
    ? t('schedule.conflict.generic')
    : isSelfBlocked(primary)
      ? t('schedule.conflict.blocked', { when: formatSpan(primary.start, primary.end, lang) })
      : t('schedule.conflict.booked', {
          title: isolate(primary.projectTitle ?? t('schedule.conflict.anotherJob')),
          when: formatSpan(primary.start, primary.end, lang),
        });
  return (
    <ListRow
      kind="fact"
      title={title}
      onPress={onOpenCalendar}
      accessibilityLabel={`${title}, ${label}`}
      trailing={
        <Text variant="callout" tone="danger" weight="600" align="end" style={{ flexShrink: 1, maxWidth: '65%' }}>
          {label}
        </Text>
      }
    />
  );
}

function formatAgeRange(
  min: number | null,
  max: number | null,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (min !== null && max !== null) return numberRange(min, max);
  if (min !== null) return t('roles.req.ageFrom', { age: min });
  return t('roles.req.ageUpTo', { age: max });
}
