import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AnimatedIcon, Chip, SearchField, Text, useSelectIconTrigger, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';
import { pickerSkillLevels, type SkillLevelOption } from '@/src/lib/skill-levels';
import { defaultSkillLevel, normalizeSkillPicks, rememberUnlistedPicks } from '@/src/lib/skill-picks';
import {
  offeredSkillValues,
  searchSkills,
  type SkillAudience,
} from '@/src/lib/skill-search';
import { SkillGroupIcon } from '@/src/screens/skills/SkillGroupIcon';
import type { SkillPick } from '@/src/shared/dto/talent';
import { TALENT_SKILLS_DETAILED_MAX } from '@/src/shared/dto/talent';
import {
  pickableGroups,
  skillLabelFromIndex,
  type SkillGroupView,
} from '@/src/shared/taxonomy/skill-taxonomy';
import type { SkillLevelScale } from '@/src/shared/taxonomy/skills';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';

// =============================================================================
// SkillsAccordion — collapsed-by-default skill groups with per-skill levels.
// -----------------------------------------------------------------------------
// Renders the live taxonomy's groups for an audience (pickableGroups):
//   adult — drop KIDS groups (School); hide-for-kids items stay
//   kid   — drop ADULTS groups and hide-for-kids items, keep KIDS groups
//           (implemented per the taxonomy, but only 'adult' is routed)
// Archived groups and skills are never offered. The taxonomy is admin-
// managed (production round 3); mounting re-checks a copy older than five
// minutes and the rows follow any update.
//
// STORED values are the skill's permanent `value` and the level's permanent
// `value`; labels in either language come from the taxonomy, level names
// from its `levelScales` (else the bundled ladders — round 4 set 3, B2:
// LANG, PRO, BACKGROUND and LICENCE all work the same way).
// Picking a leveled skill defaults to the FIRST (lowest) level. Tapping the
// chosen level again clears it: a pick with no level is valid on any scale.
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
// row here (free text from before the taxonomy, values the review retired,
// skills an admin archived) are listed under "Other skills" with their label
// so they render and stay removable; an unticked one stays on screen until
// the user leaves, so a slip is undoable.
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

  const { taxonomy, index, levels: ladders } = useSkillTaxonomy({ refreshIfStale: true });
  const groups = useMemo(() => pickableGroups(taxonomy, mode), [taxonomy, mode]);
  const offered = useMemo(() => offeredSkillValues(groups), [groups]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  // Single-open warn note, keyed by canonical skill value.
  const [warnOpenFor, setWarnOpenFor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const hits = useMemo(() => searchSkills(query, groups), [query, groups]);
  const searching = query.trim().length > 0;

  // Levels made valid for each skill's current scale: an admin can change a
  // section's scale, so a stored level may no longer be on it. The chips show
  // the normalized level and every edit emits normalized picks; the hosts
  // normalize again on save (the accordion may never have been opened).
  const picks = useMemo(
    () => normalizeSkillPicks(value, index, ladders),
    [value, index, ladders],
  );

  const pickedBySkill = useMemo(() => {
    const map = new Map<string, SkillPick>();
    for (const pick of picks) map.set(pick.skill, pick);
    return map;
  }, [picks]);

  // Unlisted picks seen on this screen, each holding the pick as last chosen
  // (so a re-tick restores its latest level). Grows during render when a new
  // one shows up — the funnel hydrates its picks after mount, and a taxonomy
  // refresh can archive a picked skill while the screen is open.
  const [unlistedSeen, setUnlistedSeen] = useState<readonly SkillPick[]>([]);
  const unlistedNow = [
    ...new Set(picks.map((pick) => pick.skill).filter((skill) => !offered.has(skill))),
  ];
  const nextSeen = rememberUnlistedPicks(unlistedSeen, unlistedNow, picks);
  if (nextSeen !== unlistedSeen) setUnlistedSeen(nextSeen);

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
    if (picks.length >= TALENT_SKILLS_DETAILED_MAX) {
      toast.showWarning(t('funnel.skills.capReached', { max: TALENT_SKILLS_DETAILED_MAX }));
      return;
    }
    onChange(normalizeSkillPicks([...picks, pick], index, ladders));
  };

  const removePick = (skillValue: string) => {
    onChange(picks.filter((pick) => pick.skill !== skillValue));
    if (warnOpenFor === skillValue) setWarnOpenFor(null);
  };

  const toggleSkill = (skillValue: string, levels: SkillLevelScale | undefined) => {
    if (pickedBySkill.has(skillValue)) {
      removePick(skillValue);
      return;
    }
    // Leveled section → default to the FIRST (lowest) level.
    const level = defaultSkillLevel(levels, ladders);
    addPick(level !== undefined ? { skill: skillValue, level } : { skill: skillValue });
  };

  const toggleUnlisted = (seen: SkillPick) => {
    if (pickedBySkill.has(seen.skill)) removePick(seen.skill);
    else addPick(seen);
  };

  /** `undefined` clears the level (the pick stays). */
  const setLevel = (skillValue: string, level: string | undefined) => {
    onChange(
      picks.map((pick) => {
        if (pick.skill !== skillValue) return pick;
        return level === undefined ? { skill: pick.skill } : { ...pick, level };
      }),
    );
  };

  // A refresh that un-archives a seen pick puts it back in its group; it
  // must not also stay under "Other skills".
  const unlistedShown = unlistedSeen.filter((seen) => !offered.has(seen.skill));

  const countInGroup = (group: SkillGroupView): number => {
    let count = 0;
    for (const section of group.sections) {
      for (const skill of section.skills) {
        if (pickedBySkill.has(skill.value)) count += 1;
      }
    }
    return count;
  };

  const rowProps = (skillValue: string, levels: SkillLevelScale | undefined, warn: boolean) => {
    const pick = pickedBySkill.get(skillValue);
    return {
      label: skillLabelFromIndex(index, skillValue, lang),
      picked: pick !== undefined,
      level: pick?.level ?? undefined,
      ladder: levels ? pickerSkillLevels(ladders, levels, pick?.level ?? undefined) : undefined,
      warn,
      warnOpen: warnOpenFor === skillValue,
      lang,
      warnTip: t('funnel.skills.warnTip'),
      levelClearHint: t('skillPicker.levelClearHint'),
      onToggle: () => toggleSkill(skillValue, levels),
      onLevel: (level: string | undefined) => setLevel(skillValue, level),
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
                    hit.sectionTitle
                      ? `${hit.groupName[lang]} · ${hit.sectionTitle[lang]}`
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
                      <SkillGroupIcon icon={group.icon} />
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
                        {group.sections.map((section) => (
                          <View key={section.id}>
                            {section.title ? (
                              <Text
                                variant="footnote"
                                tone="secondary"
                                style={{ marginTop: space[2], marginBottom: space[1] }}
                              >
                                {section.title[lang]}
                              </Text>
                            ) : null}
                            {section.skills.map((skill) => (
                              <SkillRow
                                key={skill.value}
                                {...rowProps(skill.value, section.levels ?? undefined, skill.warn)}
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

            {unlistedShown.length > 0 ? (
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
                  {unlistedShown.map((seen) => (
                    <SkillRow
                      key={seen.skill}
                      // Archived skills keep their taxonomy label; free text
                      // renders as stored.
                      label={skillLabelFromIndex(index, seen.skill, lang)}
                      picked={pickedBySkill.has(seen.skill)}
                      level={undefined}
                      ladder={undefined}
                      warn={false}
                      warnOpen={false}
                      warnTip=""
                      levelClearHint=""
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
            {t('funnel.skills.count', { count: picks.length })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// =============================================================================
// One skill row: checkbox + label (+ info glyph) and, when picked on a
// leveled section, an inline level chip row (any of the four scales).
// Localized level labels are display-only — the STORED value is always the
// level's `value`. Tapping the chosen chip again clears the level.
// In search results the row also names its group (`context`).
// =============================================================================
function SkillRow({
  label,
  context,
  picked,
  level,
  ladder,
  warn,
  warnOpen,
  warnTip,
  levelClearHint,
  lang,
  onToggle,
  onLevel,
  onWarnPress,
}: {
  label: string;
  context?: string;
  picked: boolean;
  level: string | undefined;
  /** The section's levels, lowest first; absent when it has no scale. */
  ladder: readonly SkillLevelOption[] | undefined;
  warn: boolean;
  warnOpen: boolean;
  warnTip: string;
  levelClearHint: string;
  lang: 'ar' | 'en';
  onToggle: () => void;
  /** A level's stored value, or `undefined` to clear the level. */
  onLevel: (levelValue: string | undefined) => void;
  onWarnPress: () => void;
}) {
  const theme = useTheme(lang);
  // The box springs once when a press picks the skill (motion guideline).
  const selectMotion = useSelectIconTrigger(picked);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Pressable
          onPress={() => {
            selectMotion.arm();
            onToggle();
          }}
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
          <AnimatedIcon
            trigger={selectMotion.trigger}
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
          </AnimatedIcon>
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

      {picked && ladder && ladder.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: space[2],
            paddingStart: CHECKBOX_SIZE + space[3],
            paddingBottom: space[2],
          }}
        >
          {ladder.map((option) => {
            const selected = level === option.value;
            return (
              <Chip
                key={option.value}
                label={option.label[lang]}
                size="sm"
                selected={selected}
                accessibilityHint={selected ? levelClearHint : undefined}
                onPress={() => onLevel(selected ? undefined : option.value)}
              />
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
