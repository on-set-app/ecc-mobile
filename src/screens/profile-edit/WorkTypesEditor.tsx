import type { TFunction } from 'i18next';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Chip, FieldError, FormMessage, Stack, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { joinList } from '@/src/lib/date-format';
import {
  isCategoryPicked,
  modelingKindsOffered,
  offeredCategories,
  talentCategoryLabel,
} from '@/src/lib/talent-types';
import {
  checkWorkTypes,
  toggleWorkType,
  toggleWorkTypeKind,
  toggleWorkTypeModelingKind,
  workTypeChecklist,
  workTypeGroups,
  workTypesDraft,
  type WorkTypeChecklist,
  type WorkTypeGroup,
  type WorkTypesDraft,
  type WorkTypesErrors,
} from '@/src/lib/work-types';
import type { ModelingTalentCategory, ProfileTab } from '@/src/shared/enums';
import { useTalentTypesServer } from '@/src/store/talent-types';
import { modelingKindLabel } from '@/src/screens/talent-profile/profile-words';

import { announceFirstError, ProfileFieldEditorFrame, useProfileFieldEditor } from './ProfileFieldEditor';

// =============================================================================
// Work types (WorkTypes board): Acting, Commercial, Modeling — each a tab
// producers see, offering the design's 5 (Actor, Commercial Talent, Model;
// Content Creator and Voice Talent below them). Under Model, on a set-3
// server, the kind of modeling as an optional detail (the server's
// MODELING_KIND answer). A checked type shows its "ready"
// checklist (contract B4) with done / to-do marks; a type checked here but
// not saved yet shows it after saving (nothing on a server without
// readiness, where it never would). Content creator and Voice
// over have no tab yet: picked here, they show on the profile's type line.
// Replaces the categories chips Edit profile had. Save writes `categories`.
// =============================================================================

const BOX_SIZE = 26;
const BOX_RADIUS = 8;
const BOX_CHECK_SIZE = 16;
const MARK_SIZE = 20;
const MARK_CHECK_SIZE = 12;
const MARK_RING_WIDTH = 1.5;
const PRESSED_OPACITY = 0.7;

const TAB_LABEL_KEYS: Readonly<Record<ProfileTab, string>> = {
  ACTING: 'profile.tabs.acting',
  COMMERCIAL: 'profile.tabs.commercial',
  MODELING: 'profile.tabs.modeling',
};

function kindLabel(t: TFunction, kind: string): string {
  return talentCategoryLabel(t, kind);
}

export function WorkTypesEditor() {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const server = useTalentTypesServer();
  const editor = useProfileFieldEditor((profile) => workTypesDraft(profile.categories));
  const [errors, setErrors] = useState<WorkTypesErrors | null>(null);
  const profile = editor.load.status === 'ready' ? editor.load.profile : null;
  const groups = workTypeGroups(offeredCategories(server, profile?.categories ?? []));
  const modelingKinds = modelingKindsOffered(server);

  const needKind = t('profile.editors.workTypes.errors.needKind');
  const empty = t('profile.editors.workTypes.errors.empty');

  const change = (next: (prev: WorkTypesDraft) => WorkTypesDraft) => {
    editor.setDraft(next);
    setErrors(null);
  };

  const onSave = () => {
    if (editor.draft === null) return;
    const checked = checkWorkTypes(editor.draft);
    if (!checked.ok) {
      setErrors(checked.errors);
      announceFirstError([checked.errors.empty ? empty : undefined, checked.errors.tabsWithoutKind.length > 0 ? needKind : undefined]);
      return;
    }
    void editor.save(checked.patch);
  };

  return (
    <ProfileFieldEditorFrame
      title={t('profile.manage.workTypes')}
      editor={editor}
      onSave={onSave}
      intro={t('profile.editors.workTypes.intro')}
    >
      {(draft) => (
        <Stack gap={4}>
          <FormMessage message={errors?.empty ? empty : null} />
          {groups.tabs.map((group) => (
            <WorkTypeCard
              key={group.tab}
              group={group}
              draft={draft}
              checklist={workTypeChecklist(group.tab, profile?.categories ?? [], profile?.readiness)}
              hasReadiness={profile?.readiness !== undefined}
              error={errors?.tabsWithoutKind.includes(group.tab) ? needKind : undefined}
              onToggle={() => change((prev) => toggleWorkType(prev, group))}
              onToggleKind={(kind) => change((prev) => toggleWorkTypeKind(prev, kind))}
              modelingKinds={group.tab === 'MODELING' ? modelingKinds : []}
              onToggleModelingKind={(kind) => change((prev) => toggleWorkTypeModelingKind(prev, kind))}
            />
          ))}
          {groups.untabbed.length > 0 ? (
            <Card>
              <Stack gap={3}>
                <Stack gap={1}>
                  <Text variant="headline" accessibilityRole="header">
                    {joinList(groups.untabbed.map((kind) => kindLabel(t, kind)), lang)}
                  </Text>
                  <Text variant="subhead" tone="secondary">
                    {t('profile.editors.workTypes.untabbed')}
                  </Text>
                </Stack>
                <KindChips kinds={groups.untabbed} picked={draft.categories} onToggle={(kind) => change((prev) => toggleWorkTypeKind(prev, kind))} />
              </Stack>
            </Card>
          ) : null}
        </Stack>
      )}
    </ProfileFieldEditorFrame>
  );
}

function Card({ children }: { readonly children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        paddingHorizontal: space[4],
        paddingVertical: space[4],
      }}
    >
      {children}
    </View>
  );
}

function KindChips({
  kinds,
  picked,
  onToggle,
}: {
  readonly kinds: readonly string[];
  readonly picked: readonly string[];
  readonly onToggle: (kind: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.chips}>
      {kinds.map((kind) => (
        <Chip
          key={kind}
          label={kindLabel(t, kind)}
          size="sm"
          selected={isCategoryPicked(picked, kind)}
          onPress={() => onToggle(kind)}
        />
      ))}
    </View>
  );
}

function WorkTypeCard({
  group,
  draft,
  checklist,
  hasReadiness,
  error,
  onToggle,
  onToggleKind,
  modelingKinds,
  onToggleModelingKind,
}: {
  readonly group: WorkTypeGroup;
  readonly draft: WorkTypesDraft;
  readonly checklist: WorkTypeChecklist | null;
  /** Whether the server sends readiness at all (an older one does not). */
  readonly hasReadiness: boolean;
  readonly error: string | undefined;
  readonly onToggle: () => void;
  readonly onToggleKind: (kind: string) => void;
  /** The kinds of modeling to offer under Model (none for other tabs). */
  readonly modelingKinds: readonly ModelingTalentCategory[];
  readonly onToggleModelingKind: (kind: ModelingTalentCategory) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme();
  const checked = draft.tabs.includes(group.tab);
  const title = t(TAB_LABEL_KEYS[group.tab]);
  const picked = group.kinds.filter((kind) => isCategoryPicked(draft.categories, kind));
  const subtitle = joinList((checked && picked.length > 0 ? picked : group.kinds).map((kind) => kindLabel(t, kind)), lang);
  const status =
    checked && checklist !== null
      ? checklist.ready
        ? t('profile.editors.workTypes.ready')
        : t('profile.readiness.count', { done: checklist.done, total: checklist.total })
      : null;

  return (
    <Card>
      <Stack gap={3}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel={[title, subtitle, status].filter(Boolean).join(', ')}
          style={({ pressed }) => ({
            minHeight: MIN_TOUCH_TARGET,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            opacity: pressed ? PRESSED_OPACITY : 1,
          })}
        >
          <View
            style={{
              width: BOX_SIZE,
              height: BOX_SIZE,
              borderRadius: BOX_RADIUS,
              backgroundColor: checked ? theme.text.primary : 'transparent',
              borderWidth: checked ? 0 : MARK_RING_WIDTH,
              borderColor: theme.borderControl,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {checked ? <CheckGlyph size={BOX_CHECK_SIZE} color={theme.bg} /> : null}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline">{title}</Text>
            <Text variant="subhead" tone="secondary">
              {subtitle}
            </Text>
          </View>
          {status !== null ? (
            <Text variant="subhead" weight="600" tone={checklist?.ready ? 'success' : 'accent'} tabular>
              {status}
            </Text>
          ) : null}
        </Pressable>
        {checked && group.kinds.length > 1 ? (
          <Stack gap={2}>
            <KindChips kinds={group.kinds} picked={draft.categories} onToggle={onToggleKind} />
            {error ? <FieldError message={error} /> : null}
          </Stack>
        ) : null}
        {checked && modelingKinds.length > 0 ? (
          <Stack gap={2}>
            <Stack gap={1}>
              <Text variant="subhead" weight="600">
                {t('profile.editors.workTypes.modelingKind')}
              </Text>
              <Text variant="footnote" tone="secondary">
                {t('profile.editors.workTypes.modelingKindHint')}
              </Text>
            </Stack>
            <View style={styles.chips}>
              {modelingKinds.map((kind) => (
                <Chip
                  key={kind}
                  label={modelingKindLabel(t, kind)}
                  size="sm"
                  selected={draft.categories.includes(kind)}
                  onPress={() => onToggleModelingKind(kind)}
                />
              ))}
            </View>
          </Stack>
        ) : null}
        {checked && (checklist !== null || hasReadiness) ? (
          <View
            style={{
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
              paddingTop: space[3],
              gap: space[2] + 2,
            }}
          >
            {checklist !== null ? (
              checklist.items.map((item) => (
                <View
                  key={item.key}
                  accessible
                  accessibilityLabel={`${t(`profile.editors.workTypes.items.${item.key}`)}, ${
                    item.done ? t('profile.editors.workTypes.done') : t('profile.editors.workTypes.toDo')
                  }`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] + 2 }}
                >
                  <View
                    style={{
                      width: MARK_SIZE,
                      height: MARK_SIZE,
                      borderRadius: MARK_SIZE / 2,
                      backgroundColor: item.done ? theme.success : 'transparent',
                      borderWidth: item.done ? 0 : MARK_RING_WIDTH,
                      borderColor: theme.text.tertiary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.done ? <CheckGlyph size={MARK_CHECK_SIZE} color={theme.surface} /> : null}
                  </View>
                  <Text variant="subhead" tone={item.done ? 'secondary' : 'primary'} style={{ flex: 1 }}>
                    {t(`profile.editors.workTypes.items.${item.key}`)}
                  </Text>
                </View>
              ))
            ) : (
              <Text variant="footnote" tone="secondary">
                {t('profile.editors.workTypes.checklistAfterSave')}
              </Text>
            )}
          </View>
        ) : null}
      </Stack>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
