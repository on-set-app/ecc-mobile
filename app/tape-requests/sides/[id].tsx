import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { NativeHeader, Segment, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space, typography } from '@/src/design/tokens';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  READER_DEFAULT_SIZE_INDEX,
  READER_TEXT_SIZES,
  clampReaderSizeIndex,
  getReaderSizeIndex,
  readerParagraphs,
  readerTextAlign,
  setReaderSizeIndex,
  type TextDirection,
} from '@/src/lib/reader-text';
import { withTalentRoute } from '@/src/lib/route-guard';
import { findTapeRequest } from '@/src/screens/tape/find-tape-request';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';

// =============================================================================
// Sides & brief reader (pilot T-08) — read a tape request's text comfortably.
// -----------------------------------------------------------------------------
// Opened from the tape request (T-14). Instructions and sides are two views
// of the same request, so they share one segment control (shown only when
// the request has sides). Text size lives in the bar, smaller and larger, as
// in Books; the choice persists on this phone (src/lib/reader-text.ts).
//
// Each paragraph takes its direction from its own first letter, so an English
// paragraph on an Arabic screen reads left to right and sits flush left.
// Text is selectable. There is no share or export: the sides are the
// producer's, shared with this talent for this request only.
// =============================================================================

type ReaderView = 'instructions' | 'sides';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; request: TapeRequestView };

/** Reading line height relative to the font size: looser than UI text. */
const READING_LINE_HEIGHT = 1.5;
/** Glyph sizes for the two text-size buttons in the bar. */
const SMALL_A_VARIANT = 'footnote';
const LARGE_A_VARIANT = 'title3';

function SidesReaderScreen() {
  const { id, applicationId, show } = useLocalSearchParams<{
    id: string;
    applicationId?: string;
    show?: string;
  }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? ('en' as const) : ('ar' as const);
  const theme = useTheme(lang);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [view, setView] = useState<ReaderView>(show === 'instructions' ? 'instructions' : 'sides');
  const [sizeIndex, setSizeIndex] = useState(READER_DEFAULT_SIZE_INDEX);

  useEffect(() => {
    let cancelled = false;
    void getReaderSizeIndex().then((stored) => {
      if (!cancelled) setSizeIndex(stored);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    findTapeRequest(id, applicationId)
      .then((request) => {
        if (cancelled) return;
        setLoad(
          request
            ? { status: 'ready', request }
            : { status: 'error', message: t('tapeRequest.notFound') },
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, t, { fallbackKey: 'tapes.errors.load' }),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [applicationId, id, t]);

  // The write stays outside the state updater: an updater may run twice.
  const changeSize = useCallback(
    (delta: number) => {
      const next = clampReaderSizeIndex(sizeIndex + delta);
      if (next === sizeIndex) return;
      setSizeIndex(next);
      void setReaderSizeIndex(next);
    },
    [sizeIndex],
  );

  const canShrink = sizeIndex > 0;
  const canGrow = sizeIndex < READER_TEXT_SIZES.length - 1;
  const sizeControls = useCallback(
    () => (
      <View style={styles.sizeControls}>
        <SizeButton
          variant={SMALL_A_VARIANT}
          label={t('sidesReader.smaller')}
          disabled={!canShrink}
          onPress={() => changeSize(-1)}
        />
        <SizeButton
          variant={LARGE_A_VARIANT}
          label={t('sidesReader.larger')}
          disabled={!canGrow}
          onPress={() => changeSize(1)}
        />
      </View>
    ),
    [canGrow, canShrink, changeSize, t],
  );

  if (load.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('tapeRequest.sides')} />
        <View style={styles.center}>
          {load.status === 'loading' ? (
            <ActivityIndicator color={theme.text.secondary} />
          ) : (
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
          )}
        </View>
      </View>
    );
  }

  const request = load.request;
  const hasSides = Boolean(request.sides);
  const current: ReaderView = hasSides ? view : 'instructions';
  const body = current === 'sides' && request.sides ? request.sides : request.instructions;
  const uiDirection: TextDirection = lang === 'en' ? 'ltr' : 'rtl';
  const paragraphs = readerParagraphs(body, uiDirection);
  const variant = READER_TEXT_SIZES[sizeIndex];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={request.role?.title ?? t('tapeRequest.sides')} right={sizeControls} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <Stack gap={4}>
          {hasSides ? (
            <Segment<ReaderView>
              value={current}
              onChange={setView}
              options={[
                { value: 'instructions', label: t('tapeRequest.instructions') },
                { value: 'sides', label: t('tapeRequest.sides') },
              ]}
            />
          ) : null}

          <Surface padding={4}>
            <Stack gap={4}>
              {paragraphs.map((paragraph, index) => (
                <ReaderParagraph
                  key={`${current}-${index}`}
                  text={paragraph.text}
                  direction={paragraph.direction}
                  variant={variant}
                  lang={lang}
                />
              ))}
            </Stack>
          </Surface>

          {current === 'sides' ? (
            <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t('sidesReader.private')}
            </Text>
          ) : null}
        </Stack>
      </ScrollView>
    </View>
  );
}

interface ReaderParagraphProps {
  text: string;
  direction: TextDirection;
  variant: (typeof READER_TEXT_SIZES)[number];
  lang: 'en' | 'ar';
}

function ReaderParagraph({ text, direction, variant, lang }: ReaderParagraphProps) {
  const layoutRtl = useIsRtl();
  const textAlign = readerTextAlign(direction, {
    web: Platform.OS === 'web',
    layoutRtl,
  });
  return (
    <Text
      variant={variant}
      // A reading size, not a heading: the larger steps keep regular weight.
      weight="400"
      selectable
      style={[
        { writingDirection: direction, textAlign },
        { lineHeight: readingLineHeight(variant, lang) },
      ]}
    >
      {text}
    </Text>
  );
}

/**
 * Looser leading for long reading, derived from the ramp: never tighter than
 * the style's own line height (Arabic already needs more room for marks).
 */
function readingLineHeight(variant: (typeof READER_TEXT_SIZES)[number], lang: 'en' | 'ar'): number {
  const spec = typography.scale[variant];
  const base = lang === 'en' ? spec.lineHeight : spec.arLineHeight;
  return Math.max(base, Math.round(spec.size * READING_LINE_HEIGHT));
}

interface SizeButtonProps {
  variant: typeof SMALL_A_VARIANT | typeof LARGE_A_VARIANT;
  label: string;
  disabled: boolean;
  onPress: () => void;
}

function SizeButton({ variant, label, disabled, onPress }: SizeButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={styles.sizeButton}
    >
      <Text
        variant={variant}
        weight="600"
        tone={disabled ? 'tertiary' : 'primary'}
        compact
        // Latin "A" in both languages: it is the glyph Books and Safari use.
        style={{ writingDirection: 'ltr' }}
      >
        A
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  content: { paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[8] },
  sizeControls: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Platform.OS === 'web' ? space[3] : 0,
  },
  sizeButton: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default withTalentRoute(SidesReaderScreen);
