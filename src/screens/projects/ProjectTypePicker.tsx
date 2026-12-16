import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type HostInstance } from 'react-native';

import { Chip, FieldError, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  choiceOfEntry,
  legacyChoice,
  legacyProjectTypeCopy,
  pickerShowsGroupTitles,
  projectTypePickerSections,
  type ProjectTypeChoice,
} from '@/src/lib/project-types';
import { ProjectTypeValues } from '@/src/shared/enums';
import { useProjectTypeDisplay, useProjectTypes } from '@/src/store/project-types';

// =============================================================================
// The project wizard's type field (round 4 set 3, contract §3.5): groups,
// then types, from the cached project-type list — archived nodes left out,
// except the project's own type on an edit, which stays listed (with a
// note) so the producer sees what is stored and may keep it.
//
// A server without the list (404) gets the 8 old types, as before (§3.7).
// A key the server just refused (`exclude`) is no longer offered.
// =============================================================================

export interface ProjectTypePickerProps {
  readonly label: string;
  readonly value: ProjectTypeChoice | null;
  readonly onChange: (choice: ProjectTypeChoice) => void;
  /** The project's type when the form opened (edit), kept even if archived. */
  readonly keep: string | null;
  /** A key the server refused; dropped from the choices. */
  readonly exclude: string | null;
  readonly error?: string;
  readonly fieldRef?: (node: HostInstance | null) => void;
}

export function ProjectTypePicker({
  label,
  value,
  onChange,
  keep,
  exclude,
  error,
  fieldRef,
}: ProjectTypePickerProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { taxonomy, index, support } = useProjectTypes({ refreshIfStale: true });
  const describeType = useProjectTypeDisplay();

  const selectedKey = value?.key ?? null;
  const chip = (key: string, text: string, choice: ProjectTypeChoice) => (
    <Chip
      key={key}
      label={text}
      selected={selectedKey === key}
      onPress={() => onChange(choice)}
    />
  );

  let body: ReactNode;
  if (support === 'unsupported') {
    body = (
      <ChipRow>
        {ProjectTypeValues.map((type) =>
          chip(type, t(legacyProjectTypeCopy(type)), legacyChoice(type)),
        )}
      </ChipRow>
    );
  } else {
    const sections = projectTypePickerSections(taxonomy, { keep, exclude });
    const titled = pickerShowsGroupTitles(sections);
    const listed = sections.some((s) => s.types.some((type) => type.key === selectedKey));
    // The stored type of a project the list does not name (a newer key than
    // this copy knows): still shown, selected, so the edit is honest.
    const stray = value && !listed && value.key !== exclude ? value : null;
    body = (
      <Stack gap={3}>
        {stray ? (
          <ChipRow>{chip(stray.key, describeType({ typeKey: stray.key, type: stray.legacyType }).label, stray)}</ChipRow>
        ) : null}
        {sections.map((section) => (
          <Stack key={section.slug} gap={2}>
            {titled ? (
              <Text variant="footnote" tone="secondary" accessibilityRole="header">
                {section.name[lang] || section.name.en}
              </Text>
            ) : null}
            <ChipRow>
              {section.types.map((type) =>
                chip(type.key, type.label[lang] || type.label.en, choiceOfEntry(type)),
              )}
            </ChipRow>
          </Stack>
        ))}
      </Stack>
    );
  }

  const keptArchived =
    support !== 'unsupported' && selectedKey !== null && index.get(selectedKey)?.archived === true;

  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: space[2] }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      {body}
      {keptArchived ? (
        <Text variant="footnote" tone="secondary">
          {t('projects.typePicker.archivedNote')}
        </Text>
      ) : null}
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>;
}
