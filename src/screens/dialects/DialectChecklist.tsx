import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { HostInstance } from 'react-native';

import { ChecklistField, type ChecklistSection } from '@/src/design/components/ChecklistField';
import { dialectSections } from '@/src/lib/dialect-sections';
import type { Dialect } from '@/src/shared/enums';

// =============================================================================
// DialectChecklist — every dialect picker (production round 2, decision 12).
// -----------------------------------------------------------------------------
// The grouped list the owner asked for ("make it in a list"): Egyptian
// dialects, Arabic dialects, then Other, one checkbox row each. The role
// builder caps it at 5 (the DTO's max); a talent's own list has no cap.
//
// Two label families exist for the same values — the role brief's wording
// ("Egyptian (Cairene)") and the talent's — so the caller says which.
// =============================================================================

export const DIALECT_LABEL_FAMILIES = {
  ROLE: 'projects.role.dialectOptions',
  TALENT: 'wizard.skills.dialects',
} as const satisfies Record<string, string>;

export type DialectLabelFamily = (typeof DIALECT_LABEL_FAMILIES)[keyof typeof DIALECT_LABEL_FAMILIES];

interface Props {
  readonly labelFamily: DialectLabelFamily;
  readonly selected: ReadonlySet<Dialect>;
  readonly onToggle: (dialect: Dialect) => void;
  readonly label?: string;
  readonly helper?: string;
  readonly error?: string;
  readonly errorRef?: (node: HostInstance | null) => void;
  readonly max?: number;
  readonly appearance?: 'inset' | 'plain';
}

export function DialectChecklist({ labelFamily, ...rest }: Props) {
  const { t } = useTranslation();
  const sections = useMemo<ChecklistSection<Dialect>[]>(
    () =>
      dialectSections().map((section) => ({
        key: section.id,
        ...(section.titleKey ? { title: t(section.titleKey) } : {}),
        options: section.dialects.map((dialect) => ({
          value: dialect,
          label: t(`${labelFamily}.${dialect}`),
        })),
      })),
    [labelFamily, t],
  );
  return <ChecklistField<Dialect> sections={sections} {...rest} />;
}
