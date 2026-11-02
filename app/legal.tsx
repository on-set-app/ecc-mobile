import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BackLink, Segment, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import {
  LEGAL_LAST_UPDATED,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  type LegalSection,
} from '@/src/screens/legal/content';
import {
  LEGAL_LAST_UPDATED_AR,
  PRIVACY_SECTIONS_AR,
  TERMS_SECTIONS_AR,
} from '@/src/screens/legal/content.ar';

// =============================================================================
// Legal screen — Terms & Conditions / Privacy Policy.
// -----------------------------------------------------------------------------
// Both documents ship in Arabic and English (QA 2026-11-02: it was English
// only, forced LTR, with a placeholder footer). The document follows the app
// language and its direction; the chrome goes through i18n as usual.
//
// Params: { tab?: 'terms' | 'privacy', from?: string }. Back returns to `from`
// when provided (the consent line on signup passes it) else pops the stack.
// =============================================================================

type LegalTab = 'terms' | 'privacy';

/** Extra breathing room above a section heading after an index-tap scroll. */
const SCROLL_ANCHOR_PADDING = space[4];
/** Back link and its balancing spacer share one width, centring the title. */
const LEGAL_SIDE_WIDTH = 64;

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

  const sections: LegalSection[] =
    lang === 'ar'
      ? tab === 'terms'
        ? TERMS_SECTIONS_AR
        : PRIVACY_SECTIONS_AR
      : tab === 'terms'
        ? TERMS_SECTIONS
        : PRIVACY_SECTIONS;
  const lastUpdated = lang === 'ar' ? LEGAL_LAST_UPDATED_AR : LEGAL_LAST_UPDATED;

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
            <BackLink onPress={onBack} style={{ width: LEGAL_SIDE_WIDTH }} />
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
            <View style={{ width: LEGAL_SIDE_WIDTH }} />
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
          {/* All padding lives here (not on the contentContainer) so
              children's onLayout y-offsets are directly content-relative for
              the index anchor scroll. */}
          <View
            style={{
              paddingHorizontal: space[5],
              paddingTop: space[5],
              paddingBottom: space[16],
              gap: space[5],
            }}
          >
            <View style={{ gap: space[2] }}>
              <Text variant="displayLg" tone="primary">
                {tab === 'terms' ? t('legal.tab.terms') : t('legal.tab.privacy')}
              </Text>
              <Text variant="bodySm" tone="tertiary">
                {t('legal.lastUpdated', { date: lastUpdated })}
              </Text>
            </View>

            {/* Numbered section index — tapping a row smooth-scrolls to the
                measured offset of that section. */}
            <View style={{ gap: space[3] }}>
              <Text variant="label" tone="secondary">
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
                     
                      style={{ width: 22 }}
                    >
                      {index + 1}
                    </Text>
                    <Text
                      variant="bodySm"
                      tone="primary"
                      weight="500"
                      compact
                     
                      style={{ flex: 1 }}
                    >
                      {section.title}
                    </Text>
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
                <Text variant="h2" tone="primary">
                  {`${index + 1}. ${section.title}`}
                </Text>
                <Text variant="body" tone="secondary">
                  {section.body}
                </Text>
              </View>
            ))}

            <Text variant="caption" tone="tertiary">
              {t('legal.footer')}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
