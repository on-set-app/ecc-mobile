import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DrillInIcon, Segment, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import {
  LEGAL_LAST_UPDATED,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalSection,
} from '@/src/screens/legal/content';

// =============================================================================
// Legal screen — Terms & Conditions / Privacy Policy.
// -----------------------------------------------------------------------------
// The legal documents are English-only BY DESIGN: the entire content area is
// forced LTR + left-aligned regardless of app language. Only the chrome (back
// button, "Legal" label, tab labels, "Sections" label) goes through i18n — and
// even there the AR values mirror the EN strings for tab/sections because the
// page reads as an English document.
//
// Params: { tab?: 'terms' | 'privacy', from?: string }. Back returns to `from`
// when provided (the consent line on signup passes it) else pops the stack.
// =============================================================================

type LegalTab = 'terms' | 'privacy';

/** Extra breathing room above a section heading after an index-tap scroll. */
const SCROLL_ANCHOR_PADDING = space[4];

export default function LegalScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; from?: string }>();
  const [tab, setTab] = useState<LegalTab>(
    params.tab === 'privacy' ? 'privacy' : 'terms',
  );

  const scrollRef = useRef<ScrollView>(null);
  // Section y-offsets measured via onLayout. Sections are direct children of
  // the ScrollView's content wrapper (which sits at content y=0 because all
  // padding lives INSIDE the wrapper), so each measured y is directly usable
  // as a scrollTo target. Ids are unique across both tabs (t1…t15 / p1…p12)
  // so stale entries from the other tab can never collide.
  const sectionOffsets = useRef<Record<string, number>>({});

  const sections: LegalSection[] =
    tab === 'terms' ? TERMS_SECTIONS : PRIVACY_SECTIONS;

  const onBack = () => {
    // Pop when we can: replace(from) would mount a FRESH origin screen and
    // wipe in-progress form state (review finding — a signup consent tap
    // must return to the half-filled form). `from` is the deep-link
    // fallback for a stack with no history.
    if (router.canGoBack()) {
      router.back();
    } else if (params.from) {
      router.replace(params.from as never);
    } else {
      router.back();
    }
  };

  const onTabChange = (next: LegalTab) => {
    setTab(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const rememberOffset = (id: string) => (event: LayoutChangeEvent) => {
    sectionOffsets.current[id] = event.nativeEvent.layout.y;
  };

  const scrollToSection = (id: string) => {
    const y = sectionOffsets.current[id];
    if (y !== undefined) {
      scrollRef.current?.scrollTo({
        y: Math.max(y - SCROLL_ANCHOR_PADDING, 0),
        animated: true,
      });
    }
  };

  // DrillInIcon flips with the APP language, but the index chevrons live in
  // the forced-LTR content area and must always point rightward (into the
  // document). Its 'back' glyph is the natural un-flipped rightward stroke
  // under RTL, so we pick the logical direction per language to pin the
  // rendered arrow rightward in both.
  const indexChevronDirection = i18n.language === 'ar' ? 'back' : 'forward';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Sticky header: back + "Legal" + Terms/Privacy segment. Lives
            outside the ScrollView so it stays pinned while the document
            scrolls underneath. Chrome follows the app's layout direction. */}
        <View
          style={{
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: space[3],
            gap: space[3],
            backgroundColor: theme.bg,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.border,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable
              onPress={onBack}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              style={{ width: 44, alignItems: 'flex-start' }}
            >
              <DrillInIcon direction="back" size={20} tone="secondary" />
            </Pressable>
            <Text
              variant="h2"
              tone="primary"
              weight="600"
              compact
              style={{ flex: 1, textAlign: 'center' }}
            >
              {t('legal.label')}
            </Text>
            {/* Spacer balancing the back button so the label stays centered. */}
            <View style={{ width: 44 }} />
          </View>

          <Segment<LegalTab>
            value={tab}
            onChange={onTabChange}
            options={[
              { value: 'terms', label: t('legal.tab.terms') },
              { value: 'privacy', label: t('legal.tab.privacy') },
            ]}
          />
        </View>

        <ScrollView ref={scrollRef} style={{ flex: 1 }}>
          {/* Forced-LTR content area: the legal documents are English-only by
              design, so layout direction and text alignment are pinned even
              when the app runs RTL Arabic. All padding lives here (not on the
              contentContainer) so children's onLayout y-offsets are directly
              content-relative for the index anchor scroll. */}
          <View
            style={{
              direction: 'ltr',
              paddingHorizontal: space[5],
              paddingTop: space[5],
              paddingBottom: space[16],
              gap: space[5],
            }}
          >
            <View style={{ gap: space[2] }}>
              <Text variant="displayLg" tone="primary" align="left">
                {tab === 'terms' ? t('legal.tab.terms') : t('legal.tab.privacy')}
              </Text>
              <Text variant="bodySm" tone="tertiary" align="left">
                {`Last updated ${LEGAL_LAST_UPDATED} · Available in English only`}
              </Text>
            </View>

            {/* Numbered section index — tapping a row smooth-scrolls to the
                measured offset of that section. */}
            <View style={{ gap: space[3] }}>
              <Text variant="label" tone="secondary" align="left">
                {t('legal.sections')}
              </Text>
              <Surface variant="outlined" padding={0}>
                {sections.map((section, index) => (
                  <Pressable
                    key={section.id}
                    onPress={() => scrollToSection(section.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${index + 1}. ${section.title}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space[3],
                      paddingHorizontal: space[4],
                      paddingVertical: space[3],
                      borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    }}
                  >
                    <Text
                      variant="label"
                      tone="accent"
                      weight="600"
                      compact
                      align="left"
                      style={{ width: 22 }}
                    >
                      {index + 1}
                    </Text>
                    <Text
                      variant="bodySm"
                      tone="primary"
                      weight="500"
                      compact
                      align="left"
                      style={{ flex: 1 }}
                    >
                      {section.title}
                    </Text>
                    <DrillInIcon
                      direction={indexChevronDirection}
                      size={16}
                      tone="secondary"
                    />
                  </Pressable>
                ))}
              </Surface>
            </View>

            {/* Full document — each section anchors the index above. */}
            {sections.map((section, index) => (
              <View
                key={section.id}
                onLayout={rememberOffset(section.id)}
                style={{ gap: space[2] }}
              >
                <Text variant="h2" tone="primary" align="left">
                  {`${index + 1}. ${section.title}`}
                </Text>
                <Text variant="body" tone="secondary" align="left">
                  {section.body}
                </Text>
              </View>
            ))}

            <Text variant="caption" tone="tertiary" align="left">
              {'Placeholder text for layout only — replace with the final reviewed legal copy before launch. On-Set, Cairo, Egypt · legal@onset.app'}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
