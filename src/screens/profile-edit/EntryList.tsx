import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, ConfirmAnchor, ListGroup, ListRow, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';

// =============================================================================
// The list editors' shared parts (training, recent brands): the entries as
// an inset grouped list (a row edits its entry, "Remove" at its end), and
// the buttons under the inline entry form. Nothing is written until the
// sheet's Save, so Remove needs no confirmation: Cancel takes it back.
// =============================================================================

const PRESSED_OPACITY = 0.5;

/** The ConfirmAnchor around entry `index`'s row: a question its tap asks grows from it. */
export function entryAnchor(index: number): string {
  return `entry-${index}`;
}

export interface EntryRow {
  readonly key: string;
  readonly title: string;
  readonly subtitle?: string;
}

export function EntryList({
  rows,
  onEdit,
  onRemove,
}: {
  readonly rows: readonly EntryRow[];
  readonly onEdit: (index: number) => void;
  readonly onRemove: (index: number) => void;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;
  return (
    <ListGroup>
      {rows.map((row, index) => (
        <ConfirmAnchor key={row.key} id={entryAnchor(index)}>
          <ListRow
            title={row.title}
            subtitle={row.subtitle}
            onPress={() => onEdit(index)}
            accessibilityLabel={[row.title, row.subtitle].filter(Boolean).join(', ')}
            accessibilityHint={t('profile.editors.entry.editHint')}
            trailingAction={
              <Pressable
                onPress={() => onRemove(index)}
                accessibilityRole="button"
                accessibilityLabel={t('profile.editors.entry.removeA11y', { title: row.title })}
                hitSlop={space[1]}
                style={({ pressed }) => ({
                  minHeight: MIN_TOUCH_TARGET,
                  minWidth: MIN_TOUCH_TARGET,
                  paddingHorizontal: space[2],
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? PRESSED_OPACITY : 1,
                })}
              >
                <Text variant="label" tone="danger">
                  {t('profile.editors.entry.remove')}
                </Text>
              </Pressable>
            }
          />
        </ConfirmAnchor>
      ))}
    </ListGroup>
  );
}

/** Cancel and the entry's own verb (tinted: the sheet's Save is the one amber). */
export function EntryFormButtons({
  doneLabel,
  onCancel,
  onDone,
}: {
  readonly doneLabel: string;
  readonly onCancel: () => void;
  readonly onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
      <View style={{ flexGrow: 1, flexBasis: 0, minWidth: MIN_TOUCH_TARGET * 3 }}>
        <Button label={t('common.cancel')} variant="secondary" size="md" fullWidth onPress={onCancel} />
      </View>
      <View style={{ flexGrow: 1, flexBasis: 0, minWidth: MIN_TOUCH_TARGET * 3 }}>
        <Button label={doneLabel} variant="tinted" size="md" fullWidth onPress={onDone} />
      </View>
    </View>
  );
}
