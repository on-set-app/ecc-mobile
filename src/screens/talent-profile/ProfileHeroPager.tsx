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
import {
  CameraGlyph,
  ChevronGlyph,
  PersonGlyph,
} from "@/src/design/icons/glyphs";
import { useTheme } from "@/src/design/theme";
import { color, motion, radius, space } from "@/src/design/tokens";
import { isRtlDirection, toLocaleChoice } from "@/src/i18n/direction";
import { useLayoutDirection } from "@/src/i18n/layout-direction-context";
import { claimsHeroSwipe, heroSwipeTarget } from "@/src/lib/hero-swipe";
import {
  heroLabelText,
  stepPhotoIndex,
  type HeroPhoto,
} from "@/src/lib/profile-view-model";

import { monthLabel, shotLabel } from "./profile-words";

// =============================================================================
// ProfileHeroPager — the photo at the top of the talent profile
// (ProfileOverview, ProducerHero boards): one photo at a time with its shot
// label and month, the "1/4" counter, previous / next arrows, page dots and,
// for the owner, "Edit photos".
// -----------------------------------------------------------------------------
// Width follows the screen; the height keeps the board's proportion (358 x
// 420 on the owner's profile, 358 x 440 for a producer), corners 28.
// The controls over the photo are floating chrome from the M1 kit (glass on
// iOS 26+, solid elsewhere); the dots are a plain scrim pill (an indicator,
// not a control). A sideways swipe pages too, in reading direction; the
// photo itself is an adjustable element for VoiceOver / TalkBack (swipe up
// or down to page, double-tap to open full screen).
// =============================================================================

/** Board proportions: height over width. */
export const HERO_ASPECT = { owner: 420 / 358, producer: 440 / 358 } as const;

/** Inset of the overlay controls from the photo's edges (board: 14). */
const OVERLAY_INSET = space[3];
/** Past this many photos the dots stop fitting; the counter still says it. */
const MAX_DOTS = 8;
const DOT_SIZE = 6;
const PERSON_GLYPH_SIZE = 72;
const ARROW_GLYPH_SIZE = 18;
const PILL_GLYPH_SIZE = 18;

interface Props {
  readonly photos: readonly HeroPhoto[];
  readonly name: string;
  readonly variant: keyof typeof HERO_ASPECT;
  /** Opens the full-screen viewer at a photo (only for gallery photos). */
  readonly onOpen?: (photo: HeroPhoto) => void;
  /** Owner: "Edit photos" (or "Add photos" on an empty frame). */
  readonly onEditPhotos?: () => void;
}

export function ProfileHeroPager({
  photos,
  name,
  variant,
  onOpen,
  onEditPhotos,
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
    ? heroLabelText(photo, {
        shot: (slot) => shotLabel(t, slot),
        month: monthLabel(lang),
      })
    : null;
  const position = t("profile.hero.counterA11y", {
    current: index + 1,
    total: count,
  });
  const a11yValue = [count > 1 ? position : null, label]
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
        height: width > 0 ? width * HERO_ASPECT[variant] : undefined,
        aspectRatio: width > 0 ? undefined : 1 / HERO_ASPECT[variant],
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
            accessibilityHint={canOpen ? t("profile.hero.openHint") : undefined}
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

      {/* Top: shot label at the leading edge, the counter at the trailing. */}
      {label !== null || count > 1 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: OVERLAY_INSET,
            start: OVERLAY_INSET,
            end: OVERLAY_INSET,
            flexDirection: "row",
            alignItems: "flex-start",
            gap: space[2],
          }}
        >
          <View style={{ flex: 1, alignItems: "flex-start" }}>
            {label !== null ? (
              <OverlayChip label={label} style={{ maxWidth: "100%" }} />
            ) : null}
          </View>
          {count > 1 ? (
            <OverlayChip
              label={`${index + 1}/${count}`}
              accessibilityLabel={position}
            />
          ) : null}
        </View>
      ) : null}

      {count > 1 ? (
        <>
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              start: OVERLAY_INSET - space[1],
              justifyContent: "center",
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
              top: 0,
              bottom: 0,
              end: OVERLAY_INSET - space[1],
              justifyContent: "center",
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

      {count > 1 && count <= MAX_DOTS ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            bottom: space[5],
            start: 0,
            end: 0,
            alignItems: "center",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              gap: space[1] + 2,
              paddingVertical: space[2] - 1,
              paddingHorizontal: space[2] + 2,
              borderRadius: radius.pill,
              backgroundColor: color.scrim.overlay,
            }}
          >
            {photos.map((p, i) => (
              <View
                key={p.id}
                style={{
                  width: DOT_SIZE,
                  height: DOT_SIZE,
                  borderRadius: DOT_SIZE / 2,
                  backgroundColor:
                    i === index ? color.onMedia.primary : color.onMedia.faint,
                }}
              />
            ))}
          </View>
        </View>
      ) : null}

      {onEditPhotos ? (
        <View
          pointerEvents="box-none"
          style={{ position: "absolute", bottom: space[2], end: OVERLAY_INSET }}
        >
          <OverlayPill
            label={
              count > 0
                ? t("profile.hero.editPhotos")
                : t("profile.hero.addPhotos")
            }
            icon={({ color: ink }) => (
              <CameraGlyph size={PILL_GLYPH_SIZE} color={ink} />
            )}
            onPress={onEditPhotos}
          />
        </View>
      ) : null}
    </View>
  );
}
