import { useTranslation } from 'react-i18next';

import { Tag } from '@/src/design/components';
import { formatSpan } from './day-date';
import { conflictDisplay, toConflictBadge } from '@/src/lib/conflict';
import type { ConflictInfo } from '@/src/shared/dto/availability';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// ConflictChip — the one place a conflict result becomes pixels.
// -----------------------------------------------------------------------------
// Used on Today's invitation rows, the Applications invitations and the
// booking offer. Role detail says the same thing as a "Your calendar" fact
// row (RoleRequirements). One component so the three states stay visually
// distinct everywhere:
//
//   clash     warning tone, names what it clashes with and when
//   unchecked neutral tone, says the dates aren't published — never a tick
//   clear     nothing at all
//   absent    nothing at all — `conflict: null`, no check was asked for
//
// "Clear" renders nothing on purpose. A green "no conflicts" badge on every
// card is noise that trains the eye to skip the row, which is exactly the row
// the warning will one day appear in. Surfaces that want an explicit
// all-clear (the accept dialog) pass `showClear`.
// =============================================================================

export interface ConflictChipProps {
  conflict: ConflictInfo | null | undefined;
  /** Render a quiet confirmation for a clean check instead of nothing. */
  showClear?: boolean;
  size?: 'sm' | 'md';
}

export function ConflictChip({
  conflict,
  showClear = false,
  size = 'sm',
}: ConflictChipProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const badge = toConflictBadge(conflict);

  const display = conflictDisplay(conflict, { showClear });

  if (display === 'nothing') return null;
  if (display === 'clear') {
    return <Tag label={t('schedule.conflict.clear')} tone="success" size={size} />;
  }

  if (badge.tone !== 'clash') {
    // Deliberately neutral, never success: the check did not run. The copy
    // says why, so the talent knows the silence is missing information
    // rather than an all-clear.
    return (
      <Tag label={t('schedule.conflict.unchecked')} tone="neutral" size={size} />
    );
  }

  const { primary, count } = badge;
  if (!primary) {
    return <Tag label={t('schedule.conflict.generic')} tone="warning" size={size} />;
  }

  const when = formatSpan(primary.start, primary.end, lang);
  const label = t('schedule.conflict.booked', {
    title: isolate(primary.projectTitle ?? t('schedule.conflict.anotherJob')),
    when,
  });

  return (
    <Tag
      label={
        count > 1
          ? // `count` by name, not `n`: i18next selects the plural form from a
            // variable called exactly `count`. Under any other name the lookup
            // misses every `_one`/`_other` key and renders the key path itself.
            t('schedule.conflict.more', { label, count: count - 1 })
          : label
      }
      tone="warning"
      size={size}
    />
  );
}
