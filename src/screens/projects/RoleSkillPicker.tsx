import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { HeaderTextButton, SearchField, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import {
  ROLE_SKILLS_MAX,
  roleSkillBlock,
  toggleRoleSkill,
} from '@/src/lib/role-skills';
import {
  SKILL_AUDIENCES,
  searchSkills,
  skillGroupsFor,
  unlistedSkills,
} from '@/src/lib/skill-search';
import { SkillGroupIcon } from '@/src/screens/skills/SkillGroupIcon';
import { skillLabel, type SkillGroup } from '@/src/shared/taxonomy/skills';

// =============================================================================
// RoleSkillPicker — the producer's half of the skills taxonomy.
// -----------------------------------------------------------------------------
// The talent-side SkillsAccordion picks skills WITH a proficiency level; a
// role's brief has no levels, so this is deliberately a separate component
// rather than a mode on that one — sharing them would mean threading a
// "levels off" flag through every row.
//
// One slot at a time (required OR preferred). `otherList` is what the other
// slot holds: those rows render locked with a reason, because a skill in
// both lists double-counts in the applicant ranking.
//
// Kid-only groups are dropped — a role cannot be KID until the kid-account
// work lands, so a "School" group here would ask for something unsendable.
//
// Production round 2 (decision 13): a search field and the running count sit
// above the list; a query lists matching skills flat, each with its group as
// context. Group headers lead with their glyph. Values the slot holds that
// have no row (free text written before the composer, a dialect the 5-cap
// kept as a skill) are listed under "Other skills" so they can be removed;
// they stay listed after unticking until the sheet closes.
// =============================================================================

export type RoleSkillSlot = 'required' | 'preferred';

export interface RoleSkillPickerProps {
  visible: boolean;
  slot: RoleSkillSlot;
  /** The slot being edited. Edits are staged and only applied on Done. */
  value: readonly string[];
  /** The other slot's list — rendered locked. */
  otherList: readonly string[];
  onClose: () => void;
  onDone: (next: readonly string[]) => void;
}

const CHECKBOX_SIZE = 22;
const HEADER_HEIGHT = 56;

const adultGroups: readonly SkillGroup[] = skillGroupsFor(SKILL_AUDIENCES.ADULT);

export function RoleSkillPicker({
  visible,
  slot,
  value,
  otherList,
  onClose,
  onDone,
}: RoleSkillPickerProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);

  // Staged so Cancel is a real cancel. Re-keyed on `visible` by the parent
  // (see the `key` prop at the call site) so a fresh open starts from the
  // committed list rather than the last abandoned draft.
  const [draft, setDraft] = useState<readonly string[]>(value);

  const picked = useMemo(() => new Set(draft), [draft]);
  const locked = useMemo(() => new Set(otherList), [otherList]);
  const [query, setQuery] = useState('');
  const hits = useMemo(() => searchSkills(query, adultGroups), [query]);
  const searching = query.trim().length > 0;
  // The sheet is re-mounted per open, so the committed list is the snapshot.
  const [unlisted] = useState(() => unlistedSkills(value, adultGroups));

  const toggle = (skill: string) => {
    setDraft((prev) => toggleRoleSkill(skill, prev, otherList));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SafeAreaView style={{ flex: 1 }}>
          {/* Sheet grammar: Cancel leading, the title, Done trailing. The
              edits are staged, so Cancel is a real cancel. */}
          <View
            style={{
              minHeight: HEADER_HEIGHT,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: space[3],
            }}
          >
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              <HeaderTextButton label={t('common.cancel')} onPress={onClose} />
            </View>
            <Text variant="headline" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>
              {slot === 'required'
                ? t('projects.role.skills.requiredLabel')
                : t('projects.role.skills.preferredLabel')}
            </Text>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <HeaderTextButton label={t('common.done')} emphasized onPress={() => onDone(draft)} />
            </View>
          </View>

          {/* Search and the count stay put while the list scrolls. */}
          <View style={{ paddingHorizontal: space[4], paddingBottom: space[2], gap: space[2] }}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              placeholder={t('skillPicker.searchPlaceholder')}
              clearLabel={t('skillPicker.searchClear')}
              returnKeyType="search"
              autoCorrect={false}
            />
            <Text
              variant="footnote"
              tone="secondary"
              tabular
              accessibilityLiveRegion="polite"
              style={{ paddingHorizontal: space[4] }}
            >
              {/* Deliberately NOT named `count` — i18next reads that name as a
                  plural selector and would want the full Arabic CLDR set for
                  a string that needs no plural agreement in either language. */}
              {t('projects.role.skills.selectedCount', {
                picked: draft.length,
                max: ROLE_SKILLS_MAX,
              })}
            </Text>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[2],
              paddingBottom: space[8],
              gap: space[3],
            }}
          >
            {searching ? (
              hits.length > 0 ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    backgroundColor: theme.surface,
                    paddingHorizontal: space[4],
                    paddingVertical: space[2],
                  }}
                >
                  {hits.map((hit) => (
                    <PickerRow
                      key={hit.value}
                      label={skillLabel(hit.value, lang)}
                      context={
                        hit.subTitle
                          ? `${hit.groupName[lang]} · ${hit.subTitle[lang]}`
                          : hit.groupName[lang]
                      }
                      lang={lang}
                      checked={picked.has(hit.value)}
                      disabled={roleSkillBlock(hit.value, draft, otherList) !== null}
                      hint={locked.has(hit.value) ? t('projects.role.skills.lockedHint') : undefined}
                      onPress={() => toggle(hit.value)}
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
                {adultGroups.map((group) => (
                  <SkillGroupCard
                    key={group.id}
                    group={group}
                    lang={lang}
                    picked={picked}
                    locked={locked}
                    draft={draft}
                    otherList={otherList}
                    onToggle={toggle}
                    lockedHint={t('projects.role.skills.lockedHint')}
                  />
                ))}
                {unlisted.length > 0 ? (
                  <View style={{ gap: space[2] }}>
                    <Text
                      variant="footnote"
                      tone="secondary"
                      accessibilityRole="header"
                      style={{ paddingHorizontal: space[4] }}
                    >
                      {t('skillPicker.unlistedTitle')}
                    </Text>
                    <View
                      style={{
                        borderRadius: radius.lg,
                        backgroundColor: theme.surface,
                        paddingHorizontal: space[4],
                        paddingVertical: space[2],
                      }}
                    >
                      {unlisted.map((skill) => (
                        <PickerRow
                          key={skill}
                          label={skillLabel(skill, lang)}
                          lang={lang}
                          checked={picked.has(skill)}
                          disabled={roleSkillBlock(skill, draft, otherList) !== null}
                          onPress={() => toggle(skill)}
                        />
                      ))}
                    </View>
                    <Text
                      variant="footnote"
                      tone="secondary"
                      style={{ paddingHorizontal: space[4] }}
                    >
                      {t('skillPicker.unlistedNote')}
                    </Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

// =============================================================================
// One collapsible group. Collapsed by default — the taxonomy is long enough
// that an all-open list reads as a wall rather than a menu.
// =============================================================================
function SkillGroupCard({
  group,
  lang,
  picked,
  locked,
  draft,
  otherList,
  onToggle,
  lockedHint,
}: {
  group: SkillGroup;
  lang: 'ar' | 'en';
  picked: ReadonlySet<string>;
  locked: ReadonlySet<string>;
  draft: readonly string[];
  otherList: readonly string[];
  onToggle: (skill: string) => void;
  lockedHint: string;
}) {
  const theme = useTheme(lang);
  const [open, setOpen] = useState(false);

  const count = group.subs.reduce(
    (sum, sub) => sum + sub.items.filter((item) => picked.has(item.value)).length,
    0,
  );

  return (
    <View
      style={{
        borderRadius: radius.lg,
        backgroundColor: theme.surface,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={count > 0 ? `${group.name[lang]}, ${count}` : group.name[lang]}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          minHeight: MIN_TOUCH_TARGET + space[1],
          paddingHorizontal: space[4],
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        {/* A vector glyph, never the taxonomy's emoji (no emoji as icons).
            The picked count is a plain number, not a badge. */}
        <SkillGroupIcon groupId={group.id} />
        <Text variant="rowTitle" style={{ flex: 1 }}>
          {group.name[lang]}
        </Text>
        {count > 0 ? (
          <Text variant="subhead" tone="secondary" tabular>
            {count}
          </Text>
        ) : null}
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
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

      {open ? (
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
                const isLocked = locked.has(item.value);
                const block = roleSkillBlock(item.value, draft, otherList);
                return (
                  <PickerRow
                    key={item.value}
                    label={skillLabel(item.value, lang)}
                    lang={lang}
                    checked={picked.has(item.value)}
                    // Locked reads differently from capped: one is a
                    // contradiction the producer can undo in the other list,
                    // the other is just "no room left".
                    disabled={block !== null}
                    hint={isLocked ? lockedHint : undefined}
                    onPress={() => onToggle(item.value)}
                  />
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function PickerRow({
  label,
  context,
  lang,
  checked,
  disabled,
  hint,
  onPress,
}: {
  label: string;
  /** The group a search result belongs to ("Sports · Combat"). */
  context?: string;
  lang: 'ar' | 'en';
  checked: boolean;
  disabled: boolean;
  hint?: string;
  onPress: () => void;
}) {
  const theme = useTheme(lang);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      accessibilityLabel={[label, context, hint].filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: MIN_TOUCH_TARGET,
        paddingVertical: space[1],
      }}
    >
      {/* Ink does the selecting: an ink box with a paper check. Disabled is
          a state swap (hairline box, tertiary text), never an opacity fade. */}
      <View
        style={{
          width: CHECKBOX_SIZE,
          height: CHECKBOX_SIZE,
          borderRadius: radius.xs,
          borderWidth: checked ? 0 : 1.5,
          borderColor: disabled ? theme.border : theme.borderControl,
          backgroundColor: checked ? theme.text.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? (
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
        <Text variant="callout" tone={disabled ? 'tertiary' : 'primary'}>
          {label}
        </Text>
        {context ? (
          <Text variant="footnote" tone="secondary">
            {context}
          </Text>
        ) : null}
        {hint ? (
          <Text variant="footnote" tone="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
