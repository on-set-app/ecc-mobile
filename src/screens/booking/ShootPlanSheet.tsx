import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Button,
  DateField,
  FieldError,
  FormMessage,
  FormSheet,
  Input,
  Stack,
  Text,
  TimeField,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { calendarDayToLocalDate } from '@/src/lib/apply-deadline';
import { todayCalendarDay } from '@/src/lib/calendar-days';
import {
  buildShootPlanBody,
  draftFromPlan,
  PREP_NOTES_COUNTER_FROM,
  shootPlanErrors,
  type ShootPlan,
  type ShootPlanDraft,
  type ShootPlanIssue,
} from '@/src/lib/shoot-plan';
import { BOOKING_PREP_NOTES_MAX, type UpdateShootPlanInput } from '@/src/shared/dto/booking';

// =============================================================================
// ShootPlanSheet — the producer shares or changes a booked talent's call time
// and preparation notes (PATCH /v1/bookings/:id/shoot-plan).
// -----------------------------------------------------------------------------
// The form sheet: Cancel, the title, Save. The call time is a day and a time
// on Cairo's clock (DateField + TimeField), sent as a UTC instant; the notes
// are free text up to 1000 characters, with the counter once they near it.
// Each field has its own Clear (sent as null). One message per field: a
// half-picked call time asks for its other half, a changed one in the past
// is blocked. Save sends only what changed and is muted until something has.
// The screen sends the request and owns the refusals (`message`).
// =============================================================================

const FIELDS = ['callTime', 'prepNotes'] as const;
type Field = (typeof FIELDS)[number];

const ISSUE_COPY: Record<ShootPlanIssue, string> = {
  pickTime: 'bookings.shootPlan.errors.pickTime',
  pickDay: 'bookings.shootPlan.errors.pickDay',
  past: 'bookings.shootPlan.errors.past',
  tooLong: 'bookings.shootPlan.errors.tooLong',
};

/** DateField speaks ISO datetimes; the plan keeps a Cairo calendar day. */
function dayToFieldValue(day: string | null): string | null {
  return day ? `${day}T00:00:00.000Z` : null;
}

export function ShootPlanSheet({
  visible,
  plan,
  busy,
  message,
  onCancel,
  onSave,
}: {
  visible: boolean;
  /** What the booking holds now; the form starts from it each time it opens. */
  plan: ShootPlan;
  busy: boolean;
  /** The screen's line for a refused or failed save. */
  message: string | null;
  onCancel: () => void;
  onSave: (body: UpdateShootPlanInput) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ShootPlanDraft>(() => draftFromPlan(plan));

  // Opening starts again from the booking (state reset on a prop change,
  // during render as React recommends).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(draftFromPlan(plan));
  }

  const issues = shootPlanErrors(plan, draft, new Date());
  const errors: Partial<Record<Field, string>> = {};
  for (const field of FIELDS) {
    const issue = issues[field];
    if (issue) errors[field] = t(ISSUE_COPY[issue], { max: BOOKING_PREP_NOTES_MAX });
  }
  const form = useFormErrors<Field>({ order: FIELDS, errors, values: {
      callTime: `${draft.day ?? ''} ${draft.time ? `${draft.time.hour}:${draft.time.minute}` : ''}`,
      prepNotes: draft.prepNotes,
    }, });
  const body = buildShootPlanBody(plan, draft);
  const hasCallTime = draft.day !== null || draft.time !== null;

  const save = () => {
    if (!form.validate() || !body) return;
    onSave(body);
  };

  return (
    <FormSheet
      visible={visible}
      title={t('bookings.shootPlan.sheetTitle')}
      onCancel={onCancel}
      busy={busy}
      gap={5}
      verb={{
        label: t('bookings.shootPlan.save'),
        onPress: save,
        disabled: body === null && !hasHalfPicked(draft),
      }}
    >
      <Stack gap={2}>
        <View ref={form.fieldRef('callTime')} collapsable={false} style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <DateField
              label={t('bookings.shootPlan.dayLabel')}
              value={dayToFieldValue(draft.day)}
              minDate={calendarDayToLocalDate(todayCalendarDay())}
              onChange={(iso) => {
                setDraft((d) => ({ ...d, day: iso.slice(0, 10) }));
                form.blur('callTime');
              }}
              disabled={busy}
              testID="shoot-plan-day"
            />
          </View>
          <View style={{ flex: 1 }}>
            <TimeField
              label={t('bookings.shootPlan.timeLabel')}
              value={draft.time}
              onChange={(time) => {
                setDraft((d) => ({ ...d, time }));
                form.blur('callTime');
              }}
              disabled={busy}
              testID="shoot-plan-time"
            />
          </View>
        </View>
        <FootRow
          clear={
            hasCallTime ? (
              <ClearButton
                label={t('bookings.shootPlan.clearCallTime')}
                disabled={busy}
                onPress={() => setDraft((d) => ({ ...d, day: null, time: null }))}
              />
            ) : null
          }
        >
          {form.errorFor('callTime') ? (
            <FieldError ref={form.errorRef('callTime')} message={form.errorFor('callTime') ?? ''} />
          ) : (
            <Text variant="footnote" tone="secondary">
              {t('bookings.shootPlan.callTimeHelper')}
            </Text>
          )}
        </FootRow>
      </Stack>

      <Stack gap={2}>
        <Input
          ref={form.inputRef('prepNotes')}
          label={t('bookings.shootPlan.prepLabel')}
          value={draft.prepNotes}
          onChangeText={(prepNotes) => setDraft((d) => ({ ...d, prepNotes }))}
          onBlur={() => form.blur('prepNotes')}
          placeholder={t('bookings.shootPlan.prepPlaceholder')}
          error={form.errorFor('prepNotes')}
          maxLength={BOOKING_PREP_NOTES_MAX}
          multiline
          numberOfLines={4}
          editable={!busy}
          testID="shoot-plan-notes"
        />
        {draft.prepNotes !== '' ? (
          <FootRow
            clear={
              <ClearButton
                label={t('bookings.shootPlan.clearNotes')}
                disabled={busy}
                onPress={() => setDraft((d) => ({ ...d, prepNotes: '' }))}
              />
            }
          >
            {draft.prepNotes.length >= PREP_NOTES_COUNTER_FROM ? (
              <Text variant="footnote" tone="secondary" tabular>
                {`${draft.prepNotes.length} / ${BOOKING_PREP_NOTES_MAX}`}
              </Text>
            ) : null}
          </FootRow>
        ) : null}
      </Stack>

      <FormMessage ref={form.messageRef()} message={message ?? form.message} />
      <Text variant="footnote" tone="secondary">
        {t('bookings.shootPlan.talentSees')}
      </Text>
    </FormSheet>
  );
}

/** Save stays live for a half-picked call time, so tapping it says what is missing. */
function hasHalfPicked(draft: ShootPlanDraft): boolean {
  return (draft.day === null) !== (draft.time === null);
}

/** The line under a field: its helper, error or counter, and Clear at the end. */
function FootRow({ children, clear }: { children: ReactNode; clear: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
      <View style={{ flex: 1 }}>{children}</View>
      {clear}
    </View>
  );
}

function ClearButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return <Button label={label} variant="ghost" size="sm" disabled={disabled} onPress={onPress} />;
}
