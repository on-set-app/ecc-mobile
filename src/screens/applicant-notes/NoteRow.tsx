import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { isolateLines } from '@/src/lib/isolate-lines';

import { TrashGlyph } from './NoteGlyphs';

// =============================================================================
// One note in the R-16 list: the text (each line in a first-strong isolate,
// so an English note on an Arabic screen reads the right way), who wrote it
// once the team has more than one author, when, and a trailing trash button
// labelled "Delete note" where the caller may delete it.
// =============================================================================

interface NoteRowProps {
  body: string;
  /** "You" or the teammate's company; null when authors are not named. */
  author: string | null;
  when: string;
  /** Absent: the caller may not delete this note, and no trash shows. */
  onDelete?: () => void;
}

export function NoteRow({ body, author, when, onDelete }: NoteRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={{
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingStart: space[4],
        paddingEnd: space[2],
        paddingVertical: space[3],
      }}
    >
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={[body, author, when].filter(Boolean).join(', ')}>
        <Text variant="callout">{isolateLines(body)}</Text>
        <Text variant="footnote" tone="secondary">
          {author ? `${isolate(author)} · ${when}` : when}
        </Text>
      </View>
      {onDelete ? (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={t('applicantNotes.deleteLabel')}
          style={({ pressed }) => ({
            width: MIN_TOUCH_TARGET,
            height: MIN_TOUCH_TARGET,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: MIN_TOUCH_TARGET / 2,
            backgroundColor: pressed ? theme.pressedFill : 'transparent',
          })}
        >
          <TrashGlyph color={theme.text.secondary} />
        </Pressable>
      ) : null}
    </View>
  );
}
