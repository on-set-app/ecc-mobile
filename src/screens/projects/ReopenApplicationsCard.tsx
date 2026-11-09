import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, DateField, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { reopenApplications } from '@/src/lib/project-client';
import type { ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// ReopenApplicationsCard (ON-SET Phase 7).
// -----------------------------------------------------------------------------
// Shown on a PUBLISHED project whose roles the apply-deadline sweep closed.
//
// Why this exists at all: the deadline cron is the first thing in this
// codebase's history to write Role.closedAt, and a producer who typed the
// wrong date would otherwise have to recreate the role — losing every
// application already attached to it. An automated action that a human
// cannot undo is the wrong kind of automation.
//
// It renders only when there is something to reopen. `autoClosedAt` is the
// marker: roles a producer closes deliberately (Phase 9) carry closedAt
// with autoClosedAt null and are invisible to this card, exactly as they
// are to the server-side reopen.
// =============================================================================

export interface ReopenApplicationsCardProps {
  readonly project: ProjectView;
  readonly onReopened: (project: ProjectView) => void;
}

export function ReopenApplicationsCard({
  project,
  onReopened,
}: ReopenApplicationsCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const [deadline, setDeadline] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const autoClosed = project.roles.filter((r) => r.autoClosedAt !== null);
  if (project.status !== 'PUBLISHED' || autoClosed.length === 0) return null;

  const onSubmit = async () => {
    if (!deadline || submitting) return;
    setSubmitting(true);
    try {
      const updated = await reopenApplications(project.id, { applyDeadline: deadline });
      onReopened(updated);
      toast.showSuccess(t('projects.reopen.success', { count: autoClosed.length }));
      setDeadline(null);
    } catch (err) {
      // The server's own words carry the specifics ("must be in the future",
      // "must be on or before shootStart") better than a generic retry
      // message would.
      toast.showError(
        err instanceof ApiError ? err.message : t('projects.reopen.error'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // A box because the producer acts on it (DESIGN.md): headline, one
  // sentence, the date and the action. No eyebrow above the heading.
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, padding: space[4] }}>
      <Stack gap={3}>
        <Text variant="headline">{t('projects.reopen.label')}</Text>
        <Text variant="callout" tone="secondary">
          {t('projects.reopen.body', { count: autoClosed.length })}
        </Text>
        <DateField
          label={t('projects.reopen.newDeadlineLabel')}
          helper={t('projects.reopen.newDeadlineHint')}
          value={deadline}
          onChange={setDeadline}
          minDate={new Date()}
          maxDate={project.shootStart ? new Date(project.shootStart) : undefined}
          placeholder={t('common.pickDate')}
        />
        <View style={{ marginTop: space[1] }}>
          <Button
            label={t('projects.reopen.cta')}
            variant="primary"
            size="md"
            fullWidth
            // Disabled until a date is picked. Reopening without moving the
            // deadline forward hands the roles straight back to the hourly
            // sweep, so the server rejects it anyway — better to make that
            // unreachable than to explain it after the fact.
            disabled={!deadline || submitting}
            loading={submitting}
            onPress={() => void onSubmit()}
          />
        </View>
      </Stack>
    </View>
  );
}
