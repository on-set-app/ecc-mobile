import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Button, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import {
  ROLE_SKILLS_MAX,
  roleSkillBlock,
  toggleRoleSkill,
} from '@/src/lib/role-skills';
import {
  SKILL_GROUPS,
  skillLabel,
  type SkillGroup,
} from '@/src/shared/taxonomy/skills';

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

const adultGroups: readonly SkillGroup[] = SKILL_GROUPS.filter(
  (group) => group.kidOnly !== true,
);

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
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: space[5],
              paddingVertical: space[3],
            }}
          >
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
            >
              <Text variant="label" tone="secondary">
                {t('common.cancel')}
              </Text>
            </Pressable>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {(slot === 'required'
                ? t('projects.role.skills.requiredLabel')
                : t('projects.role.skills.preferredLabel')
              ).toUpperCase()}
            </Text>
          </View>

          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: space[5],
              paddingBottom: space[4],
              gap: space[3],
            }}
          >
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
          </ScrollView>

          <View
            style={{
              paddingHorizontal: space[5],
              paddingTop: space[3],
              paddingBottom: space[4],
              borderTopWidth: 1,
              borderTopColor: theme.border,
              gap: space[3],
            }}
          >
            <Text variant="caption" tone="tertiary">
              {/* Deliberately NOT named `count` — i18next reads that name as a
                  plural selector and would want the full Arabic CLDR set for
                  a string that needs no plural agreement in either language. */}
              {t('projects.role.skills.selectedCount', {
                picked: draft.length,
                max: ROLE_SKILLS_MAX,
              })}
            </Text>
            <Button
              label={t('common.done')}
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => onDone(draft)}
            />
          </View>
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
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={group.name[lang]}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingVertical: space[3],
          paddingHorizontal: space[4],
        }}
      >
        <Text variant="h2" compact>
          {group.icon}
        </Text>
        <Text variant="h3" tone="primary" style={{ flex: 1 }}>
          {group.name[lang]}
        </Text>
        {count > 0 ? (
          <View
            style={{
              minWidth: 24,
              paddingHorizontal: space[2],
              paddingVertical: 2,
              borderRadius: radius.pill,
              backgroundColor: theme.accentSoft,
              alignItems: 'center',
            }}
          >
            <Text variant="caption" weight="700" compact style={{ color: theme.accent }}>
              {count}
            </Text>
          </View>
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
                  variant="label"
                  tone="tertiary"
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
  lang,
  checked,
  disabled,
  hint,
  onPress,
}: {
  label: string;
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
      accessibilityLabel={hint ? `${label} — ${hint}` : label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingVertical: space[2],
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <View
        style={{
          width: CHECKBOX_SIZE,
          height: CHECKBOX_SIZE,
          borderRadius: radius.xs,
          borderWidth: checked ? 0 : 1.5,
          borderColor: theme.border,
          backgroundColor: checked ? theme.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? (
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
            <Path
              d="M4 12.5 L9.5 18 L20 6.5"
              stroke={theme.accentContrast}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="body" tone={checked ? 'primary' : 'secondary'}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" tone="tertiary">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
