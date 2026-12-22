import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import { usePayLabel } from '@/src/design/components/PayBadge';
import { numberRange } from '@/src/lib/bidi';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// The project page's roles, as the design draws a project's roles: one card
// of icon rows, a row per role with "type · playing age · pay" under its
// title, and, once the talent applied, where the application stands. A tap
// opens the role, where the talent applies (the fit check lives there).
// =============================================================================

export function ProjectRoleList({
  roles,
  lang,
  onOpen,
}: {
  roles: readonly DiscoverRoleView[];
  lang: 'en' | 'ar';
  onOpen: (roleId: string) => void;
}) {
  return (
    <ListGroup>
      {roles.map((role) => (
        <ProjectRoleRow key={role.id} role={role} lang={lang} onOpen={onOpen} />
      ))}
    </ListGroup>
  );
}

function ProjectRoleRow({
  role,
  lang,
  onOpen,
}: {
  role: DiscoverRoleView;
  lang: 'en' | 'ar';
  onOpen: (roleId: string) => void;
}) {
  const { t } = useTranslation();
  const pay = usePayLabel(role.payStatus, role.payAmountEgp, lang);
  const category = talentCategoryLabel(t, role.category);
  const age =
    role.ageMin !== null && role.ageMax !== null
      ? numberRange(role.ageMin, role.ageMax)
      : role.ageMin !== null
        ? t('projects.role.ageInlineMinOnly', { min: role.ageMin })
        : role.ageMax !== null
          ? t('projects.role.ageInlineMaxOnly', { max: role.ageMax })
          : null;
  const status =
    role.myApplicationStatus !== null
      ? t(`applications.status.${role.myApplicationStatus}`, { defaultValue: role.myApplicationStatus })
      : null;
  const meta = [category, age, pay.label, status].filter(Boolean).join(' · ');
  return (
    <ListRow
      icon="person.crop.circle"
      title={role.title}
      subtitle={meta}
      accessibilityLabel={[role.title, category, age, pay.a11y, status].filter(Boolean).join(', ')}
      onPress={() => onOpen(role.id)}
    />
  );
}
