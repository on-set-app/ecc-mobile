import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Chip, SearchField, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import {
  searchSkills,
  skillGroupsFor,
  unlistedSkills,
  type SkillAudience,
} from '@/src/lib/skill-search';
import { SkillGroupIcon } from '@/src/screens/skills/SkillGroupIcon';
import type { SkillPick } from '@/src/shared/dto/talent';
import { TALENT_SKILLS_DETAILED_MAX } from '@/src/shared/dto/talent';
import {
  SKILL_LEVELS,
  skillLabel,
  type SkillGroup,
  type SkillLevelScale,
} from '@/src/shared/taxonomy/skills';

// =============================================================================
// SkillsAccordion — collapsed-by-default skill groups with per-skill levels.
// -----------------------------------------------------------------------------
// Renders the taxonomy groups for an audience (skillGroupsFor):
//   adult — drop kidOnly groups (School); kidHide items stay
//   kid   — drop kidHide groups/items, keep kidOnly (implemented per the
//           taxonomy flags, but only 'adult' is routed)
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
//
// Production round 2 (decision 13): a search field (pinned while the list
// scrolls) finds any skill by its Arabic or English name and lists matches
// flat with their group as context; ticking one there is the same pick as in
// its group. Each group header leads with its glyph. Stored picks with no
// row here (free text from before the taxonomy, values the review retired)
// are listed under "Other skills" so they render and stay removable; an
// unticked one stays on screen until the user leaves, so a slip is undoable.
// =============================================================================

export interface SkillsAccordionProps {
  mode: SkillAudience;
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

export function SkillsAccordion({
  mode,
  value,
  onChange,
  header,
  showSummary = true,
}: SkillsAccordionProps) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const toast = useToast();

  const groups = useMemo(() => skillGroupsFor(mode), [mode]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  // Single-open warn note, keyed by canonical skill value.
  const [warnOpenFor, setWarnOpenFor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const hits = useMemo(() => searchSkills(query, groups), [query, groups]);
  const searching = query.trim().length > 0;

  const pickedBySkill = useMemo(() => {
    const map = new Map<string, SkillPick>();
    for (const pick of value) map.set(pick.skill, pick);
    return map;
  }, [value]);

  // Unlisted picks seen on this screen, with the pick as first seen (so a
  // re-tick restores its level). Grows during render when a new one shows
  // up — the funnel hydrates its picks after mount.
  const [unlistedSeen, setUnlistedSeen] = useState<readonly SkillPick[]>([]);
  const unlistedNow = unlistedSkills(
    value.map((pick) => pick.skill),
    groups,
  );
  const newlyUnlisted = unlistedNow.filter(
    (skill) => !unlistedSeen.some((seen) => seen.skill === skill),
  );
  if (newlyUnlisted.length > 0) {
    setUnlistedSeen((prev) => [
      ...prev,
      ...newlyUnlisted.flatMap((skill) => {
        const pick = pickedBySkill.get(skill);
        return pick && !prev.some((seen) => seen.skill === skill) ? [pick] : [];
      }),
    ]);
  }

  const toggleGroup = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const addPick = (pick: SkillPick) => {
    // Shared-contract cap: SkillsDetailedInput.max(40). The taxonomy offers
    // more selectable skills than the cap, so gate here instead of letting
    // the wizard submit fail two screens later (review finding).
    //
    // Q2.11 (T-01): the gate used to return in silence, so the 41st through
    // 45th taps did nothing at all and the counter just sat at 40 — the
    // checkbox looked broken. Say the cap out loud instead.
    if (value.length >= TALENT_SKILLS_DETAILED_MAX) {
      toast.showWarning(t('funnel.skills.capReached', { max: TALENT_SKILLS_DETAILED_MAX }));
      return;
    }
    onChange([...value, pick]);
  };

  const removePick = (skillValue: string) => {
    onChange(value.filter((pick) => pick.skill !== skillValue));
    if (warnOpenFor === skillValue) setWarnOpenFor(null);
  };

  const toggleSkill = (skillValue: string, levels: SkillLevelScale | undefined) => {
    if (pickedBySkill.has(skillValue)) {
      removePick(skillValue);
      return;
    }
    // Leveled subgroup → default to the FIRST canonical Arabic level.
    const level = levels ? SKILL_LEVELS[levels].ar[0] : undefined;
    addPick(level !== undefined ? { skill: skillValue, level } : { skill: skillValue });
  };

  const toggleUnlisted = (seen: SkillPick) => {
    if (pickedBySkill.has(seen.skill)) removePick(seen.skill);
    else addPick(seen);
  };

  const setLevel = (skillValue: string, level: string) => {
    onChange(value.map((pick) => (pick.skill === skillValue ? { ...pick, level } : pick)));
  };

  const countInGroup = (group: SkillGroup): number => {
    let count = 0;
    for (const sub of group.subs) {
      for (const item of sub.items) {
        if (pickedBySkill.has(item.value)) count += 1;
      }
    }
    return count;
  };

  const rowProps = (skillValue: string, levels: SkillLevelScale | undefined, warn: boolean) => {
    const pick = pickedBySkill.get(skillValue);
    return {
      label: skillLabel(skillValue, lang),
      picked: pick !== undefined,
      level: pick?.level,
      scale: levels,
      warn,
      warnOpen: warnOpenFor === skillValue,
      lang,
      warnTip: t('funnel.skills.warnTip'),
      onToggle: () => toggleSkill(skillValue, levels),
      onLevel: (level: string) => setLevel(skillValue, level),
      onWarnPress: () => setWarnOpenFor((prev) => (prev === skillValue ? null : skillValue)),
    };
  };

  const surface = { backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' as const };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        // The search field stays pinned while the groups scroll under it.
        stickyHeaderIndices={[header ? 1 : 0]}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingBottom: space[4],
          gap: space[5],
        }}
      >
        {header ?? null}
        <View style={{ backgroundColor: theme.bg, paddingVertical: space[1] }}>
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder={t('skillPicker.searchPlaceholder')}
            clearLabel={t('skillPicker.searchClear')}
            returnKeyType="search"
            autoCorrect={false}
          />
        </View>

        {searching ? (
          hits.length > 0 ? (
            <View style={[surface, { paddingHorizontal: space[4], paddingVertical: space[2] }]}>
              {hits.map((hit) => (
                <SkillRow
                  key={hit.value}
                  {...rowProps(hit.value, hit.levels, hit.warn)}
                  context={
                    hit.subTitle
                      ? `${hit.groupName[lang]} · ${hit.subTitle[lang]}`
                      : hit.groupName[lang]
                  }
                />
              ))}
            </View>
          ) : (
            <Text variant="callout" tone="secondary" style={{ paddingHorizontal: space[4] }}>
              {t('skillPicker.noMatches')}
            </Text>
          )
        ) : (
          <>
            <View style={surface}>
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
                    {/* Group header: glyph, name, picked count as text, chevron. */}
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
                      <SkillGroupIcon groupId={group.id} />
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
                            {sub.items.map((item) => (
                              <SkillRow
                                key={item.value}
                                {...rowProps(item.value, sub.levels, item.warn === true)}
                              />
                            ))}
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </Fragment>
                );
              })}
            </View>

            {unlistedSeen.length > 0 ? (
              <View style={{ gap: space[2] }}>
                <Text
                  variant="footnote"
                  tone="secondary"
                  accessibilityRole="header"
                  style={{ paddingHorizontal: space[4] }}
                >
                  {t('skillPicker.unlistedTitle')}
                </Text>
                <View style={[surface, { paddingHorizontal: space[4], paddingVertical: space[2] }]}>
                  {unlistedSeen.map((seen) => (
                    <SkillRow
                      key={seen.skill}
                      label={skillLabel(seen.skill, lang)}
                      picked={pickedBySkill.has(seen.skill)}
                      level={undefined}
                      scale={undefined}
                      warn={false}
                      warnOpen={false}
                      warnTip=""
                      lang={lang}
                      onToggle={() => toggleUnlisted(seen)}
                      onLevel={() => undefined}
                      onWarnPress={() => undefined}
                    />
                  ))}
                </View>
                <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
                  {t('skillPicker.unlistedNote')}
                </Text>
              </View>
            ) : null}
          </>
        )}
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
// In search results the row also names its group (`context`).
// =============================================================================
function SkillRow({
  label,
  context,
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
  context?: string;
  picked: boolean;
  level: string | undefined;
  scale: SkillLevelScale | undefined;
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
          accessibilityLabel={context ? `${label}, ${context}` : label}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            flex: 1,
            minHeight: MIN_TOUCH_TARGET,
            paddingVertical: context ? space[1] : 0,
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
          <View style={{ flex: 1 }}>
            <Text variant="callout">{label}</Text>
            {context ? (
              <Text variant="footnote" tone="secondary">
                {context}
              </Text>
            ) : null}
          </View>
        </Pressable>

        {warn ? (
          <Pressable
            onPress={onWarnPress}
            accessibilityRole="button"
            // Name the skill: every row's tip button otherwise reads the same.
            accessibilityLabel={`${label}: ${warnTip}`}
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
