import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Tag, Text } from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { numberRange } from '@/src/lib/bidi';
import { roleApplyState } from '@/src/lib/role-apply-gate';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// The project page's roles (round 4, "Project page B"): one inset card, a row
// per role with its gender · age · pay and an Apply button. A role the talent
// already applied to shows its status instead; a finished shoot shows no
// button. The title opens the role; Apply opens it with the apply step
// started (the fit check and the note sheet live on the role page).
// =============================================================================

/** Press feedback on the role title (a text link, not a filled row). */
const PRESSED_OPACITY = 0.6;

export function ProjectRoleList({
  roles,
  lang,
  count,
  onOpen,
}: {
  roles: readonly DiscoverRoleView[];
  lang: 'en' | 'ar';
  /** The project's role count, or null while it isn't known for sure. */
  count: number | null;
  onOpen: (roleId: string, apply: boolean) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  return (
    <View style={{ gap: space[2], paddingTop: space[2] }}>
      <Text variant="headline" accessibilityRole="header" style={{ paddingHorizontal: space[1] }}>
        {count === null
          ? t('roles.project.rolesTitleNoCount')
          : t('roles.project.rolesTitle', { count })}
      </Text>
      <View style={{ backgroundColor: theme.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
        {roles.map((role, i) => (
          <View key={role.id}>
            {i > 0 ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{
                  height: StyleSheet.hairlineWidth,
                  marginStart: space[4],
                  backgroundColor: theme.border,
                }}
              />
            ) : null}
            <ProjectRoleRow role={role} lang={lang} onOpen={onOpen} />
          </View>
        ))}
      </View>
    </View>
  );
}

function ProjectRoleRow({
  role,
  lang,
  onOpen,
}: {
  role: DiscoverRoleView;
  lang: 'en' | 'ar';
  onOpen: (roleId: string, apply: boolean) => void;
}) {
  const { t } = useTranslation();
  const pay = usePayLabel(role.payStatus, role.payAmountEgp, lang);

  const gender = role.gender
    ? t(`projects.role.genderOptions.${role.gender}`, { defaultValue: role.gender })
    : null;
  const age =
    role.ageMin !== null && role.ageMax !== null
      ? numberRange(role.ageMin, role.ageMax)
      : role.ageMin !== null
        ? t('projects.role.ageInlineMinOnly', { min: role.ageMin })
        : role.ageMax !== null
          ? t('projects.role.ageInlineMaxOnly', { max: role.ageMax })
          : null;
  const meta = [gender, age, pay.label].filter(Boolean).join(' · ');
  // The role page's own gate: no Apply once the shoot has ended or the
  // apply-by date has passed.
  const state = roleApplyState({
    myApplicationStatus: role.myApplicationStatus,
    shootEnd: role.project.shootEnd,
    applyDeadline: role.project.applyDeadline,
  });
  const ended = role.closedAt !== null || (state !== 'open' && state !== 'applied');

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingStart: space[4],
        paddingEnd: space[3],
        paddingVertical: space[3],
      }}
    >
      <Pressable
        onPress={() => onOpen(role.id, false)}
        accessibilityRole="link"
        accessibilityLabel={[role.title, gender, age, pay.a11y].filter(Boolean).join(', ')}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: MIN_TOUCH_TARGET,
          justifyContent: 'center',
          gap: 2,
          opacity: pressed ? PRESSED_OPACITY : 1,
        })}
      >
        <Text variant="headline" uiDirection numberOfLines={2}>
          {role.title}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="secondary" tabular numberOfLines={2}>
            {meta}
          </Text>
        ) : null}
      </Pressable>
      {role.myApplicationStatus !== null ? (
        <Tag
          label={t(`applications.status.${role.myApplicationStatus}`, {
            defaultValue: role.myApplicationStatus,
          })}
          tone={applicationStatusTone(role.myApplicationStatus)}
        />
      ) : ended ? null : (
        <Button
          label={t('roles.detail.apply')}
          variant="tinted"
          size="sm"
          accessibilityLabel={t('roles.project.applyA11y', { role: role.title })}
          onPress={() => onOpen(role.id, true)}
        />
      )}
    </View>
  );
}
