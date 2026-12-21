import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ScrollView,
  type ScrollViewInstance,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import {
  ListGroup,
  ListRow,
  SheetHeader,
  Segment,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import {
  PageIllustration,
  usePageIllustrationSize,
} from '@/src/design/illustrations/PageIllustration';
import { PAGE_ILLUSTRATION_TITLE_GAP } from '@/src/design/illustrations/page-illustration-size';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { formatDayYear } from '@/src/lib/date-format';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import {
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalSection,
} from '@/src/screens/legal/content';
import {
  PRIVACY_SECTIONS_AR,
  TERMS_SECTIONS_AR,
} from '@/src/screens/legal/content.ar';

// =============================================================================
// Legal screen — Terms of Service / Privacy Policy.
// -----------------------------------------------------------------------------
// Both documents ship in Arabic and English (QA 2026-11-02: it was English
// only, forced LTR, with a placeholder footer). The document follows the app
// language and its direction; the chrome goes through i18n as usual.
//
// N-05. Presented as a modal: native bar, title "Terms & privacy", Done
// trailing (a read-only sheet has only Done). The Terms tab opens with the
// platform principles in one card, the short version of the rules.
// Params: { tab?: 'terms' | 'privacy', from?: string }. Done pops the stack;
// with no history (a deep link) it goes to `from` (the signup consent line
// passes it), else home.
// =============================================================================

type LegalTab = 'terms' | 'privacy';

/** "YYYY-MM-DD" prefix of a legal version id. */
const VERSION_DATE_LENGTH = 10;
/** Extra breathing room above a section heading after an index-tap scroll. */
const SCROLL_ANCHOR_PADDING = space[4];
/** Room above the segment, so it does not touch the bar once it sticks. */
const SEGMENT_PADDING_TOP = space[2];
/**
 * The art cannot share a view with the segment (only a direct scroll child
 * can stick), so it pads itself down to the shared art-to-title gap, counting
 * the segment's own top padding.
 */
const ART_PADDING_BOTTOM = Math.max(PAGE_ILLUSTRATION_TITLE_GAP - SEGMENT_PADDING_TOP, 0);

export default function LegalScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; from?: string }>();
  const [tab, setTab] = useState<LegalTab>(
    params.tab === 'privacy' ? 'privacy' : 'terms',
  );

  const scrollRef = useRef<ScrollViewInstance>(null);
  // Section y-offsets measured via onLayout. Sections are direct children of
  // the ScrollView's content wrapper (which sits at content y=0 because all
  // padding lives INSIDE the wrapper), so each measured y is directly usable
  // as a scrollTo target. Ids are unique across both tabs (t1…t15 / p1…p12)
  // so stale entries from the other tab can never collide.
  const sectionOffsets = useRef<Record<string, number>>({});
  // The document block sits under the sticky segment, so section offsets
  // (measured inside it) are shifted by its own top.
  const documentTop = useRef(0);
  const segmentHeight = useRef(0);
  // The binder scrolls away above the sticky segment; when it is hidden (large
  // text, short windows) the segment is the first child again.
  const showArt = usePageIllustrationSize() !== null;

  const sections: LegalSection[] =
    lang === 'ar'
      ? tab === 'terms'
        ? TERMS_SECTIONS_AR
        : PRIVACY_SECTIONS_AR
      : tab === 'terms'
        ? TERMS_SECTIONS
        : PRIVACY_SECTIONS;
  // The date comes from the consent version itself ("2026-07-27-…"), so the
  // date shown always matches what the user agreed to (N-05), formatted like
  // every other date in the app.
  const version = tab === 'terms' ? LEGAL_DOC_VERSIONS.TERMS : LEGAL_DOC_VERSIONS.PRIVACY;
  const lastUpdated = formatDayYear(`${version.slice(0, VERSION_DATE_LENGTH)}T12:00:00`, lang);

  const onBack = () => {
    // Pop when we can: replace(from) would mount a FRESH origin screen and
    // wipe in-progress form state (review finding — a signup consent tap
    // must return to the half-filled form). `from` is the deep-link
    // fallback for a stack with no history.
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace((params.from ?? '/') as never);
    }
  };

  const onTabChange = (next: LegalTab) => {
    setTab(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const rememberOffset = (id: string) => (event: LayoutChangeEvent) => {
    sectionOffsets.current[id] = documentTop.current + event.nativeEvent.layout.y;
  };

  const scrollToSection = (id: string) => {
    const y = sectionOffsets.current[id];
    if (y !== undefined) {
      scrollRef.current?.scrollTo({
        // Land below the sticky segment, not under it.
        y: Math.max(y - segmentHeight.current - SCROLL_ANCHOR_PADDING, 0),
        animated: true,
      });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Presented as a modal and read-only: the native bar with Done only
          (modal grammar), no Back and no hand-drawn header row. */}
      <SheetHeader
        title={t('legal.label')}
        rightAction={{ label: t('common.done'), emphasized: true, onPress: onBack }}
      />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        stickyHeaderIndices={[showArt ? 1 : 0]}
      >
        {showArt ? (
          <View
            style={{
              paddingHorizontal: space[4],
              paddingTop: SEGMENT_PADDING_TOP,
              paddingBottom: ART_PADDING_BOTTOM,
            }}
          >
            <PageIllustration kind="binder" />
          </View>
        ) : null}

        {/* Sticky: the Terms / Privacy segment stays reachable while the
            document scrolls under it. */}
        <View
          onLayout={(e) => {
            segmentHeight.current = e.nativeEvent.layout.height;
          }}
          style={{
            paddingHorizontal: space[4],
            paddingTop: SEGMENT_PADDING_TOP,
            paddingBottom: space[3],
            backgroundColor: theme.bg,
          }}
        >
          <Segment<LegalTab>
            value={tab}
            onChange={onTabChange}
            options={[
              { value: 'terms', label: t('legal.tab.terms') },
              { value: 'privacy', label: t('legal.tab.privacy') },
            ]}
          />
        </View>

        {/* All padding lives here (not on the contentContainer) so
            children's onLayout y-offsets are directly content-relative for
            the index anchor scroll. The segment above already names the
            document, so there is no big repeated title — just its date. */}
        <View
          onLayout={(e) => {
            documentTop.current = e.nativeEvent.layout.y;
          }}
          style={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16],
            gap: space[6],
          }}
        >
          {tab === 'terms' ? (
            <Surface padding={4}>
              <Stack gap={2}>
                <Text variant="headline" accessibilityRole="header">
                  {t('legal.principles.title')}
                </Text>
                <Text variant="callout">{t('legal.principles.body')}</Text>
              </Stack>
            </Surface>
          ) : null}

          <Text variant="footnote" tone="secondary">
            {t('legal.lastUpdated', { date: lastUpdated })}
          </Text>

          {/* Section index — tapping a row smooth-scrolls to the measured
              offset of that section. */}
          <ListGroup header={t('legal.sections')}>
            {sections.map((section, index) => (
              <ListRow
                key={section.id}
                title={`${index + 1}. ${section.title}`}
                chevron={false}
                onPress={() => scrollToSection(section.id)}
                accessibilityLabel={`${index + 1}. ${section.title}`}
              />
            ))}
          </ListGroup>

          {/* Full document — each section anchors the index above. */}
          {sections.map((section, index) => (
            <View
              key={section.id}
              onLayout={rememberOffset(section.id)}
              style={{ gap: space[2] }}
            >
              <Text variant="headline" accessibilityRole="header">
                {`${index + 1}. ${section.title}`}
              </Text>
              <Text variant="body">{section.body}</Text>
            </View>
          ))}

          <Text variant="footnote" tone="secondary">
            {t('legal.footer')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
