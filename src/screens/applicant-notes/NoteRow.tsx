import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size, space } from '@/src/design/tokens';
import { isolateLines } from '@/src/lib/isolate-lines';

import { TrashGlyph } from './NoteGlyphs';

// =============================================================================
// One private note in the R-16 list: the text (each line in a first-strong
// isolate, so an English note on an Arabic screen reads the right way), when
// it was written, and a trailing trash button labelled "Delete note".
// =============================================================================

interface NoteRowProps {
  body: string;
  when: string;
  onDelete: () => void;
}

export function NoteRow({ body, when, onDelete }: NoteRowProps) {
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
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${body}, ${when}`}>
        <Text variant="callout">{isolateLines(body)}</Text>
        <Text variant="footnote" tone="secondary">
          {when}
        </Text>
      </View>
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
    </View>
  );
}
