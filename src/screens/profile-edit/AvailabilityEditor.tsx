import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, DateField, ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { toLocaleChoice } from '@/src/i18n/direction';
import {
  availabilityDraft,
  checkAvailability,
  takesAvailableFrom,
  toggleGovernorate,
  type AvailabilityDraft,
  type AvailabilityErrors,
} from '@/src/lib/availability-form';
import { CALENDAR_DAY_LENGTH } from '@/src/shared/constants/schedule';
import { governorateLabel } from '@/src/lib/location-labels';
import { knowsDesignFields } from '@/src/lib/design-fields';
import { knowsProfilePhase } from '@/src/lib/profile-view-model';
import { knowsValueLists, offeredValues, valueLabelKey } from '@/src/lib/value-lists';
import { availableFromWindow } from '@/src/shared/dto/talent';
import { EgyptGovernorates } from '@/src/shared/taxonomy/egypt';

import { ToggleRow } from './ChoiceFields';
import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';
import { SubEditorRows } from './pages/SubEditorRows';

// =============================================================================
// Availability (UX phase B3a): the work status (Open to work, Limited
// availability, Not available), the day the talent is open from (Limited
// and Not available only; empty is "until I change it"), and how far they
// travel, with the governorates for "Selected governorates". A modal form
// sheet over the profile, like the other field editors; the rules are in
// src/lib/availability-form.ts. The status pill, the Overview manage row
// and Edit profile's "Availability & travel" row open it. A server before
// B3a is offered only the answers it stores. A valid passport is asked here
// too (sent only when changed), and Work preferences (remote work,
// schedule) opens from the top of the page.
// =============================================================================

const CHECK_SIZE = 18;

/** The availability draft, and the passport answer asked with it. */
type AvailabilityPageDraft = AvailabilityDraft & { readonly hasPassport: boolean | null };

/** A calendar day as the local-midnight Date the calendar compares with. */
function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function AvailabilityEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const editor = useProfileFieldEditor<AvailabilityPageDraft>((profile) => ({
    ...availabilityDraft(profile),
    hasPassport: profile.hasPassport ?? null,
  }));
  const [errors, setErrors] = useState<AvailabilityErrors>({});
  const profile = editor.load.status === 'ready' ? editor.load.profile : null;
  // The draft the editor opened with (the frame keeps it, serialised), as
  // it was: Save compares with it, so a sheet left open past Cairo midnight
  // still compares with the day it opened on.
  const openedWith = editor.load.status === 'ready' ? editor.load.initial : null;
  const initial = useMemo(
    () => (openedWith !== null ? (JSON.parse(openedWith) as AvailabilityPageDraft) : null),
    [openedWith],
  );
  const knowsNewLists = profile !== null && knowsValueLists(profile);
  const knowsStatus = profile !== null && knowsProfilePhase(profile);
  const fromWindow = availableFromWindow();

  const errorText = {
    availableFrom: errors.availableFrom ? t('profile.editors.availability.errors.window') : undefined,
    governorates: errors.governorates ? t('profile.editors.availability.errors.governorates') : undefined,
  };

  const onSave = () => {
    if (editor.draft === null || initial === null) return;
    const checked = checkAvailability(editor.draft, initial, { knowsNewLists, knowsStatus });
    if (!checked.ok) {
      setErrors(checked.errors);
      announceFirstError([
        checked.errors.availableFrom ? t('profile.editors.availability.errors.window') : undefined,
        checked.errors.governorates ? t('profile.editors.availability.errors.governorates') : undefined,
      ]);
      if (Object.keys(checked.errors).length === 0) void editor.save(null);
      return;
    }
    // The passport answer goes only when it changed (a picked answer).
    const passport =
      editor.draft.hasPassport !== null && editor.draft.hasPassport !== initial.hasPassport
        ? { hasPassport: editor.draft.hasPassport }
        : {};
    void editor.save({ ...checked.patch, ...passport });
  };

  const check = (selected: boolean) =>
    selected ? <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} /> : undefined;

  return (
    <ProfileFieldEditorFrame
      title={t('profile.manage.availability')}
      editor={editor}
      onSave={onSave}
      intro={t('profile.editors.availability.intro')}
    >
      {(draft) => (
        <Stack gap={6}>
          {profile ? (
            <SubEditorRows
              page="availability"
              profile={profile}
              server={{ phase: knowsStatus, designFields: knowsDesignFields(profile) }}
            />
          ) : null}
          {knowsStatus ? (
            <Stack gap={4}>
              <ListGroup header={t('profile.editors.availability.statusHeader')}>
                {offeredValues('availability', knowsNewLists).map((status) => (
                  <ListRow
                    key={status}
                    title={t(valueLabelKey('availability', status))}
                    chevron={false}
                    selected={draft.status === status}
                    trailing={check(draft.status === status)}
                    onPress={() => editor.setDraft((prev) => ({ ...prev, status }))}
                  />
                ))}
              </ListGroup>
              {draft.status !== null && takesAvailableFrom(draft.status) ? (
                <Stack gap={2}>
                  <DateField
                    label={t('profile.editors.availability.fromLabel')}
                    helper={t('profile.editors.availability.fromHelper')}
                    error={errorText.availableFrom}
                    value={draft.availableFrom ? `${draft.availableFrom}T00:00:00.000Z` : null}
                    onChange={(iso) => {
                      editor.setDraft((prev) => ({ ...prev, availableFrom: iso.slice(0, CALENDAR_DAY_LENGTH) }));
                      setErrors((prev) => ({ ...prev, availableFrom: undefined }));
                    }}
                    minDate={dayToDate(fromWindow.min)}
                    maxDate={dayToDate(fromWindow.max)}
                  />
                  {draft.availableFrom !== null ? (
                    <Button
                      label={t('profile.editors.availability.clearDate')}
                      variant="ghost"
                      size="md"
                      onPress={() => {
                        editor.setDraft((prev) => ({ ...prev, availableFrom: null }));
                        setErrors((prev) => ({ ...prev, availableFrom: undefined }));
                      }}
                    />
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          ) : null}

          <ListGroup header={t('profile.editors.availability.travelHeader')}>
            {offeredValues('travel', knowsNewLists).map((travel) => (
              <ListRow
                key={travel}
                title={t(valueLabelKey('travel', travel))}
                chevron={false}
                selected={draft.travel === travel}
                trailing={check(draft.travel === travel)}
                onPress={() => {
                  editor.setDraft((prev) => ({ ...prev, travel }));
                  setErrors((prev) => ({ ...prev, governorates: undefined }));
                }}
              />
            ))}
          </ListGroup>

          {draft.travel === 'SELECTED_GOVERNORATES' ? (
            <Stack gap={2}>
              <ListGroup header={t('profile.editors.availability.governoratesHeader')}>
                {EgyptGovernorates.map((governorate) => {
                  const selected = draft.governorates.includes(governorate);
                  return (
                    <ListRow
                      key={governorate}
                      title={governorateLabel(governorate, lang)}
                      chevron={false}
                      selected={selected}
                      trailing={check(selected)}
                      onPress={() => {
                        editor.setDraft((prev) => ({
                          ...prev,
                          governorates: toggleGovernorate(prev.governorates, governorate),
                        }));
                        setErrors((prev) => ({ ...prev, governorates: undefined }));
                      }}
                    />
                  );
                })}
              </ListGroup>
              {errorText.governorates ? (
                <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
                  {errorText.governorates}
                </Text>
              ) : null}
            </Stack>
          ) : null}

          <ToggleRow
            label={t('hub.field.passport')}
            value={draft.hasPassport}
            onChange={(hasPassport) => editor.setDraft((prev) => ({ ...prev, hasPassport }))}
            yesLabel={t('hub.answer.yes')}
            noLabel={t('hub.answer.no')}
          />
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}
