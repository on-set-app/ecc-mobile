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
  Button,
  ListGroup,
  ListRow,
  ScreenHeader,
  ScreenShell,
  Segment,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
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
// The design's Terms & privacy: a pushed page with the header drawn in it
// (round Back, "Terms & privacy"), the platform principles in one card (the
// short version of the rules), then the full documents under a sticky
// Terms / Privacy segment, and a Back button at the end.
// Params: { tab?: 'terms' | 'privacy', from?: string }. Back pops the stack;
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
  const segmentTop = useRef(0);
  const scrollY = useRef(0);
  const segmentHeight = useRef(0);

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
    // The new document starts under the segment; above it nothing moves.
    if (scrollY.current > segmentTop.current) {
      scrollRef.current?.scrollTo({ y: segmentTop.current, animated: false });
    }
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
    <ScreenShell>
      <ScreenHeader
        title={t('legal.label')}
        onBack={onBack}
        style={{ paddingHorizontal: space[4], paddingTop: space[2] }}
      />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={64}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
      >
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4] }}>
          <Surface padding={4}>
            <Stack gap={2}>
              <Text variant="title3" accessibilityRole="header">
                {t('legal.principles.title')}
              </Text>
              <Text variant="callout">{t('legal.principles.body')}</Text>
            </Stack>
          </Surface>
        </View>

        {/* Sticky: the Terms / Privacy segment stays reachable while the
            document scrolls under it. */}
        <View
          onLayout={(e) => {
            segmentTop.current = e.nativeEvent.layout.y;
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

          <Button label={t('common.back')} variant="secondary" size="lg" fullWidth onPress={onBack} />
        </View>
      </ScrollView>
    </ScreenShell>
  );
}
