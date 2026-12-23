import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  PanResponder,
  Pressable,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { OverlayChip, OverlayPill, RoundButton } from "@/src/design/components";
import { ChevronGlyph, PersonGlyph } from "@/src/design/icons/glyphs";
import { useTheme } from "@/src/design/theme";
import { color, motion, radius, space } from "@/src/design/tokens";
import { isRtlDirection, toLocaleChoice } from "@/src/i18n/direction";
import { useLayoutDirection } from "@/src/i18n/layout-direction-context";
import { claimsHeroSwipe, heroSwipeTarget } from "@/src/lib/hero-swipe";
import { roundButtonMetrics, RoundButtonSizes } from "@/src/lib/floating-chrome";
import {
  heroLabelText,
  heroShotType,
  stepPhotoIndex,
  type HeroPhoto,
} from "@/src/lib/profile-view-model";

import { formatDuration, PlayGlyph } from "./MediaBadges";
import { shotLabel } from "./profile-words";

// =============================================================================
// ProfileHeroPager — the photo at the top of the talent profile: one photo
// at a time with ONE chip at the top-start corner ("Natural headshot ·
// 1/4"), previous / next arrows at 45% of the height, and the page dots on
// a dark pill (the current one a 20-wide bar).
// -----------------------------------------------------------------------------
// Width follows the screen; the height is 4.4 / 4 of it in every mode, the
// hero radius. The chip and arrows are floating chrome (glass on iOS 26+,
// solid elsewhere); the dots are a plain scrim pill (an indicator, not a
// control). A sideways swipe pages too, in reading direction; the
// photo itself is an adjustable element for VoiceOver / TalkBack (swipe up
// or down to page, double-tap to open full screen).
// =============================================================================

/** The design's proportion, height over width (4 : 4.4), in every mode. */
export const HERO_ASPECT = 4.4 / 4;

/** Inset of the overlay controls from the photo's edges (board: 14). */
const OVERLAY_INSET = space[3];
/** Past this many photos the dots stop fitting; the counter still says it. */
const MAX_DOTS = 8;
const DOT_SIZE = 6;
/** Half the compact round button's hit box: the arrows centre on ARROW_LINE. */
const ARROW_HALF = roundButtonMetrics(RoundButtonSizes.Compact).hitBox / 2;
/** The current page's dot is a short bar. */
const ACTIVE_DOT_WIDTH = 20;
/** The arrows' centre line, from the top (the design: 45%). */
const ARROW_LINE = '45%';
const PERSON_GLYPH_SIZE = 72;
const ARROW_GLYPH_SIZE = 18;
const SHOWREEL_GLYPH_SIZE = 22;

interface Props {
  readonly photos: readonly HeroPhoto[];
  readonly name: string;
  /** Opens the full-screen viewer at a photo (only for gallery photos). */
  readonly onOpen?: (photo: HeroPhoto) => void;
  /** What a tap on the photo does, when it is not the full-screen viewer. */
  readonly openHint?: string;
  /** A fixed height instead of the profile's proportion (Manage media: 282). */
  readonly height?: number;
  /** The applicant page: "Showreel 0:48" at the bottom-start corner, playing the reel. */
  readonly showreel?: { readonly durationMs: number | null; readonly onPlay: () => void };
}

export function ProfileHeroPager({
  photos,
  name,
  onOpen,
  openHint,
  height,
  showreel,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const direction = useLayoutDirection();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [rawIndex, setIndex] = useState(0);
  const count = photos.length;
  // The list can shrink under us (a photo removed in the editor).
  const index = Math.min(rawIndex, Math.max(count - 1, 0));
  const photo = photos[index] ?? null;

  const step = (delta: number) =>
    setIndex((i) => stepPhotoIndex(Math.min(i, count - 1), delta, count));

  // The swipe lives on a View AROUND the photo's Pressable and claims the
  // move in the capture phase, so a sideways drag takes the gesture from the
  // tap (a Pressable's own responder would otherwise keep it). Rules in
  // src/lib/hero-swipe.ts. Rebuilt only when the direction or count change.
  const rtl = isRtlDirection(direction);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) =>
          claimsHeroSwipe(g, count),
        onMoveShouldSetPanResponder: (_e, g) => claimsHeroSwipe(g, count),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          setIndex((i) =>
            heroSwipeTarget({ dx: g.dx, vx: g.vx, rtl, index: i, count }),
          );
        },
      }),
    [rtl, count],
  );

  // The neighbours load ahead, so a swipe or an arrow lands on a ready photo.
  const prevUrl = photos[index - 1]?.url;
  const nextUrl = photos[index + 1]?.url;
  useEffect(() => {
    const urls = [prevUrl, nextUrl].filter(
      (url): url is string => url !== undefined,
    );
    if (urls.length > 0)
      void Image.prefetch(urls, "memory-disk").catch(() => undefined);
  }, [prevUrl, nextUrl]);

  const label = photo
    ? heroLabelText(photo, { index, total: count }, (slot) => shotLabel(t, slot))
    : null;
  const shot = photo ? heroShotType(photo) : null;
  const position = t("profile.hero.counterA11y", {
    current: index + 1,
    total: count,
  });
  const a11yValue = [count > 1 ? position : null, shot !== null ? shotLabel(t, shot) : null]
    .filter(Boolean)
    .join(". ");
  const canOpen =
    photo !== null && photo.mediaIndex !== null && onOpen !== undefined;

  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    switch (e.nativeEvent.actionName) {
      case "increment":
        step(1);
        break;
      case "decrement":
        step(-1);
        break;
      case "activate":
        if (canOpen && photo) onOpen(photo);
        break;
    }
  };

  return (
    <View
      onLayout={onLayout}
      style={{
        width: "100%",
        height: height ?? (width > 0 ? width * HERO_ASPECT : undefined),
        aspectRatio: height !== undefined || width > 0 ? undefined : 1 / HERO_ASPECT,
        borderRadius: radius.hero,
        overflow: "hidden",
        backgroundColor: theme.chip,
      }}
    >
      {photo ? (
        <View {...swipe.panHandlers} style={{ flex: 1 }}>
          <Pressable
            onPress={canOpen ? () => onOpen(photo) : undefined}
            accessible
            accessibilityRole="adjustable"
            // The name stays the label; the position and shot go in the value,
            // which iOS and Android announce again on every page change.
            accessibilityLabel={t("profile.headshotA11y", { name })}
            accessibilityValue={a11yValue ? { text: a11yValue } : undefined}
            accessibilityHint={canOpen ? (openHint ?? t("profile.hero.openHint")) : undefined}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
              ...(canOpen ? [{ name: "activate" as const }] : []),
            ]}
            onAccessibilityAction={onAccessibilityAction}
            style={{ flex: 1 }}
          >
            <Image
              key={photo.id}
              source={{ uri: photo.url }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={reduceMotion ? 0 : motion.duration.fast}
              accessibilityIgnoresInvertColors
            />
          </Pressable>
        </View>
      ) : (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t("profile.noHeadshot")}
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <PersonGlyph size={PERSON_GLYPH_SIZE} color={theme.text.tertiary} />
        </View>
      )}

      {/* One chip at the leading top corner: the shot and the position. */}
      {label !== null ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", top: OVERLAY_INSET, start: OVERLAY_INSET, end: OVERLAY_INSET }}
        >
          <OverlayChip label={label} style={{ maxWidth: "100%" }} />
        </View>
      ) : null}

      {count > 1 ? (
        <>
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: ARROW_LINE,
              start: OVERLAY_INSET - space[1],
              transform: [{ translateY: -ARROW_HALF }],
            }}
          >
            <RoundButton
              size="compact"
              mirrored
              disabled={index === 0}
              accessibilityLabel={t("profile.hero.previous")}
              onPress={() => step(-1)}
            >
              {({ color: ink }) => (
                <ChevronGlyph size={ARROW_GLYPH_SIZE} color={ink} />
              )}
            </RoundButton>
          </View>
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: ARROW_LINE,
              end: OVERLAY_INSET - space[1],
              transform: [{ translateY: -ARROW_HALF }],
            }}
          >
            <RoundButton
              size="compact"
              mirrored
              disabled={index === count - 1}
              accessibilityLabel={t("profile.hero.next")}
              onPress={() => step(1)}
            >
              {({ color: ink }) => (
                <ChevronGlyph size={ARROW_GLYPH_SIZE} color={ink} toEnd />
              )}
            </RoundButton>
          </View>
        </>
      ) : null}

      {/* The bottom row: the Showreel pill at the start (the applicant
          page), the page dots centred, or at the end beside the pill. One
          row, so the reading direction places both. */}
      {showreel || (count > 1 && count <= MAX_DOTS) ? (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            // The dots alone keep the profile's place; the pill's 48 hit box sits lower.
            bottom: showreel ? space[2] : space[3],
            start: 0,
            end: 0,
            paddingHorizontal: OVERLAY_INSET - space[1],
            flexDirection: "row",
            alignItems: "center",
            justifyContent: showreel ? "space-between" : "center",
          }}
        >
          {showreel ? (
            <OverlayPill
              label={
                showreel.durationMs !== null
                  ? t("profile.showreel.pill", { duration: formatDuration(showreel.durationMs) })
                  : t("profile.showreel.label")
              }
              accessibilityHint={t("profile.showreel.playHint")}
              icon={() => <PlayGlyph size={SHOWREEL_GLYPH_SIZE} />}
              onPress={showreel.onPlay}
            />
          ) : null}
          {count > 1 && count <= MAX_DOTS ? (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space[2],
                paddingVertical: space[2],
                paddingHorizontal: space[3],
                marginEnd: showreel ? space[1] : 0,
                borderRadius: radius.pill,
                backgroundColor: color.scrim.overlay,
              }}
            >
              {photos.map((p, i) => (
                <View
                  key={p.id}
                  style={{
                    width: i === index ? ACTIVE_DOT_WIDTH : DOT_SIZE,
                    height: DOT_SIZE,
                    borderRadius: DOT_SIZE / 2,
                    backgroundColor:
                      i === index ? color.onMedia.primary : color.onMedia.faint,
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
