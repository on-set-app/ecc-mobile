import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Chip, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import type { SkillPick } from '@/src/shared/dto/talent';
import { TALENT_SKILLS_DETAILED_MAX } from '@/src/shared/dto/talent';
import {
  SKILL_GROUPS,
  SKILL_LEVELS,
  skillLabel,
  type SkillGroup,
  type SkillSubgroup,
} from '@/src/shared/taxonomy/skills';

// =============================================================================
// SkillsAccordion — collapsed-by-default skill groups with per-skill levels.
// -----------------------------------------------------------------------------
// Renders SKILL_GROUPS filtered by audience mode:
//   adult — drop kidOnly groups (School); kidHide items stay (they hide from
//           KIDS, not adults)
//   kid   — drop kidHide groups/items, keep kidOnly (implemented per the
//           taxonomy flags, but Phase 3 only routes 'adult')
//
// STORED values are canonical Arabic (item.value / SKILL_LEVELS[scale].ar[i]);
// English strings are display-only via skillLabel/SKILL_LEVELS[scale].en.
// Picking a leveled skill defaults to the FIRST canonical Arabic level.
//
// ON-SET 2 (pilot A-04): one inset group, a headline row per group with the
// picked count as plain text and a chevron, hairlines between groups. Ink
// does the selecting (checkbox fill and level chips). warn-flagged skills
// carry an info glyph; tapping it shows the safety note as a footnote under
// the row — one open at a time — not a coloured box.
// =============================================================================

export interface SkillsAccordionProps {
  mode: 'adult' | 'kid';
  value: SkillPick[];
  onChange: (next: SkillPick[]) => void;
  /** Rendered at the top of the accordion's own scroll (a screen title). */
  header?: ReactNode;
  /**
   * The "Selected · n skills" line under the list. Off when the host screen
   * already says the count (the funnel's footer).
   */
  showSummary?: boolean;
}

const CHECKBOX_SIZE = 22;

interface VisibleGroup {
  id: string;
  icon: string;
  name: SkillGroup['name'];
  subs: readonly SkillSubgroup[];
}

function visibleGroupsForMode(mode: 'adult' | 'kid'): VisibleGroup[] {
  if (mode === 'adult') {
    return SKILL_GROUPS.filter((group) => group.kidOnly !== true);
  }
  // Kid mode: whole kidHide groups vanish, kidHide items vanish, kidOnly
  // (School) stays. Empty subgroups/groups are pruned after item filtering.
  return SKILL_GROUPS.filter((group) => group.kidHide !== true)
    .map((group) => ({
      id: group.id,
      icon: group.icon,
      name: group.name,
      subs: group.subs
        .map((sub) => ({ ...sub, items: sub.items.filter((item) => item.kidHide !== true) }))
        .filter((sub) => sub.items.length > 0),
    }))
    .filter((group) => group.subs.length > 0);
}

export function SkillsAccordion({
  mode,
  value,
  onChange,
  header,
  showSummary = true,
}: SkillsAccordionProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const toast = useToast();

  const groups = useMemo(() => visibleGroupsForMode(mode), [mode]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  // Single-open warn note, keyed by canonical skill value.
  const [warnOpenFor, setWarnOpenFor] = useState<string | null>(null);

  const pickedBySkill = useMemo(() => {
    const map = new Map<string, SkillPick>();
    for (const pick of value) map.set(pick.skill, pick);
    return map;
  }, [value]);

  const toggleGroup = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSkill = (skillValue: string, sub: SkillSubgroup) => {
    if (pickedBySkill.has(skillValue)) {
      onChange(value.filter((pick) => pick.skill !== skillValue));
      if (warnOpenFor === skillValue) setWarnOpenFor(null);
      return;
    }
    // Shared-contract cap: SkillsDetailedInput.max(40). The taxonomy offers
    // more selectable skills than the cap, so gate here instead of letting
    // the wizard submit fail two screens later (review finding).
    //
    // Q2.11 (T-01): the gate used to return in silence, so the 41st through
    // 45th taps did nothing at all and the counter just sat at 40 — the
    // checkbox looked broken. Say the cap out loud instead.
    if (value.length >= TALENT_SKILLS_DETAILED_MAX) {
      toast.showWarning(
        t('funnel.skills.capReached', { max: TALENT_SKILLS_DETAILED_MAX }),
      );
      return;
    }
    // Leveled subgroup → default to the FIRST canonical Arabic level.
    const level = sub.levels ? SKILL_LEVELS[sub.levels].ar[0] : undefined;
    onChange([...value, level !== undefined ? { skill: skillValue, level } : { skill: skillValue }]);
  };

  const setLevel = (skillValue: string, level: string) => {
    onChange(
      value.map((pick) => (pick.skill === skillValue ? { ...pick, level } : pick)),
    );
  };

  const countInGroup = (group: VisibleGroup): number => {
    let count = 0;
    for (const sub of group.subs) {
      for (const item of sub.items) {
        if (pickedBySkill.has(item.value)) count += 1;
      }
    }
    return count;
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingBottom: space[4],
          gap: space[5],
        }}
      >
        {header}
        <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
          {groups.map((group, groupIndex) => {
            const isOpen = expanded.has(group.id);
            const count = countInGroup(group);
            return (
              <Fragment key={group.id}>
                {groupIndex > 0 ? (
                  <View
                    style={{
                      height: StyleSheet.hairlineWidth,
                      backgroundColor: theme.border,
                      marginStart: space[4],
                    }}
                  />
                ) : null}
                {/* Group header: name, picked count as text, chevron. The
                    taxonomy's emoji icons are not drawn — emoji render
                    differently on every platform and read as decoration. */}
                <Pressable
                  onPress={() => toggleGroup(group.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={
                    count > 0
                      ? `${group.name[lang]}, ${t('funnel.skills.count', { count })}`
                      : group.name[lang]
                  }
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space[3],
                    minHeight: size.row,
                    paddingVertical: space[3],
                    paddingHorizontal: space[4],
                    backgroundColor: pressed ? theme.pressedFill : 'transparent',
                  })}
                >
                  <Text variant="headline" style={{ flex: 1 }}>
                    {group.name[lang]}
                  </Text>
                  {count > 0 ? (
                    <Text variant="footnote" tone="secondary" tabular>
                      {count}
                    </Text>
                  ) : null}
                  <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M6 9 L12 15 L18 9"
                        stroke={theme.text.tertiary}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </View>
                </Pressable>

                {isOpen ? (
                  <View style={{ paddingHorizontal: space[4], paddingBottom: space[3] }}>
                    {group.subs.map((sub, subIndex) => (
                      <View key={sub.title?.en ?? `sub-${subIndex}`}>
                        {sub.title ? (
                          <Text
                            variant="footnote"
                            tone="secondary"
                            style={{ marginTop: space[2], marginBottom: space[1] }}
                          >
                            {sub.title[lang]}
                          </Text>
                        ) : null}
                        {sub.items.map((item) => {
                          const pick = pickedBySkill.get(item.value);
                          return (
                            <SkillRow
                              key={item.value}
                              label={skillLabel(item.value, lang)}
                              picked={pick !== undefined}
                              level={pick?.level}
                              scale={sub.levels}
                              warn={item.warn === true}
                              warnOpen={warnOpenFor === item.value}
                              lang={lang}
                              warnTip={t('funnel.skills.warnTip')}
                              onToggle={() => toggleSkill(item.value, sub)}
                              onLevel={(level) => setLevel(item.value, level)}
                              onWarnPress={() =>
                                setWarnOpenFor((prev) => (prev === item.value ? null : item.value))
                              }
                            />
                          );
                        })}
                      </View>
                    ))}
                  </View>
                ) : null}
              </Fragment>
            );
          })}
        </View>
      </ScrollView>

      {showSummary ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: space[4],
            paddingVertical: space[2],
          }}
        >
          <Text variant="footnote" tone="secondary">
            {t('funnel.skills.selected')}
          </Text>
          <Text variant="footnote" tone="secondary" tabular accessibilityLiveRegion="polite">
            {t('funnel.skills.count', { count: value.length })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// =============================================================================
// One skill row: checkbox + label (+ info glyph) and, when picked on a
// leveled subgroup, an inline level chip row. Localized level labels are
// display-only — the STORED value is always the canonical Arabic string.
// =============================================================================
function SkillRow({
  label,
  picked,
  level,
  scale,
  warn,
  warnOpen,
  warnTip,
  lang,
  onToggle,
  onLevel,
  onWarnPress,
}: {
  label: string;
  picked: boolean;
  level: string | undefined;
  scale: 'LANG' | 'PRO' | undefined;
  warn: boolean;
  warnOpen: boolean;
  warnTip: string;
  lang: 'ar' | 'en';
  onToggle: () => void;
  onLevel: (canonicalArabicLevel: string) => void;
  onWarnPress: () => void;
}) {
  const theme = useTheme(lang);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: picked }}
          aria-checked={picked}
          accessibilityLabel={label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            flex: 1,
            minHeight: MIN_TOUCH_TARGET,
          }}
        >
          <View
            style={{
              width: CHECKBOX_SIZE,
              height: CHECKBOX_SIZE,
              borderRadius: radius.xs,
              borderWidth: picked ? 0 : 1.5,
              borderColor: theme.borderControl,
              backgroundColor: picked ? theme.text.primary : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {picked ? (
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M4 12.5 L9.5 18 L20 6.5"
                  stroke={theme.bg}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : null}
          </View>
          <Text variant="callout" style={{ flex: 1 }}>
            {label}
          </Text>
        </Pressable>

        {warn ? (
          <Pressable
            onPress={onWarnPress}
            accessibilityRole="button"
            accessibilityLabel={warnTip}
            accessibilityState={{ expanded: warnOpen }}
            style={{
              width: MIN_TOUCH_TARGET,
              height: MIN_TOUCH_TARGET,
              marginEnd: -space[3],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Circle cx={12} cy={12} r={9} stroke={theme.text.secondary} strokeWidth={1.8} />
              <Path d="M12 11 V16.5" stroke={theme.text.secondary} strokeWidth={1.8} strokeLinecap="round" />
              <Path d="M12 7.6 V7.7" stroke={theme.text.secondary} strokeWidth={2.4} strokeLinecap="round" />
            </Svg>
          </Pressable>
        ) : null}
      </View>

      {warn && warnOpen ? (
        <Text
          variant="footnote"
          tone="secondary"
          style={{ paddingStart: CHECKBOX_SIZE + space[3], marginBottom: space[2] }}
        >
          {warnTip}
        </Text>
      ) : null}

      {picked && scale ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: space[2],
            paddingStart: CHECKBOX_SIZE + space[3],
            paddingBottom: space[2],
          }}
        >
          {SKILL_LEVELS[scale].ar.map((canonical, index) => (
            <Chip
              key={canonical}
              label={SKILL_LEVELS[scale][lang][index]}
              size="sm"
              selected={level === canonical}
              onPress={() => onLevel(canonical)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
