import {
  PRODUCER_GROUP_COMPANY_TYPE,
  ProducerAccountGroupValues,
  producerAccountGroupForCompanyType,
  producerEntityTypeForAccountGroup,
  type ProducerAccountGroup,
  type ProducerCompanyType,
  type ProducerEntityType,
} from '../shared/enums';
import type {
  ProducerAccountTypeTaxonomyView,
  ProducerAccountTypeView,
} from '../shared/taxonomy/producer-account-types';

// =============================================================================
// Producer account groups and types (round 4 set 3, contract §3.6/§5.2) —
// what the sign-up wizard, Edit profile and the profile pages read from the
// cached list. Pure.
// =============================================================================

/** The groups in the list's display order (all four, even if one is missing). */
export function producerAccountGroupOrder(
  taxonomy: ProducerAccountTypeTaxonomyView,
): ProducerAccountGroup[] {
  const listed = taxonomy.groups.map((g) => g.group);
  return [...listed, ...ProducerAccountGroupValues.filter((g) => !listed.includes(g))];
}

/** A group's types that can be picked now (archived ones are left out). */
export function activeAccountTypes(
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
): ProducerAccountTypeView[] {
  return taxonomy.groups.find((g) => g.group === group)?.types.filter((t) => !t.archived) ?? [];
}

/**
 * Whether the producer has to choose a type. With one type (or none) in the
 * group there is nothing to choose: the step is skipped and the type is
 * implied — today every group has exactly one (Agreed changes).
 */
export function accountTypeChoiceNeeded(
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
): boolean {
  return activeAccountTypes(taxonomy, group).length > 1;
}

/**
 * The type to send for `group`: the producer's pick while it is still an
 * active type of that group, else the group's only type. Undefined when
 * there is no type to send — no active type at all (the server then gives
 * the group's default) or several and none picked (the type step asks).
 */
export function resolveAccountTypeKey(
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
  picked: string | null,
): string | undefined {
  const active = activeAccountTypes(taxonomy, group);
  if (picked && active.some((t) => t.key === picked)) return picked;
  return active.length === 1 ? active[0].key : undefined;
}

/** Several types and none of them picked: the profile can't be sent yet. */
export function accountTypeMissing(
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
  picked: string | null,
): boolean {
  return accountTypeChoiceNeeded(taxonomy, group) && !resolveAccountTypeKey(taxonomy, group, picked);
}

/** A type's label in `lang`, archived ones included; null for an unknown key. */
export function accountTypeLabel(
  taxonomy: ProducerAccountTypeTaxonomyView,
  key: string | null | undefined,
  lang: 'en' | 'ar',
): string | null {
  if (!key) return null;
  for (const group of taxonomy.groups) {
    const type = group.types.find((t) => t.key === key);
    if (type) return type.label[lang];
  }
  return null;
}

/** The entity type a group stands for, as the list says (or the §5.2 rule). */
export function accountGroupEntityType(
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
): ProducerEntityType {
  return (
    taxonomy.groups.find((g) => g.group === group)?.entityType ??
    producerEntityTypeForAccountGroup(group)
  );
}

/** The producer's group: the server's field, or derived from `companyType`. */
export function producerAccountGroupOf(profile: {
  companyType: ProducerCompanyType;
  accountGroup?: ProducerAccountGroup;
}): ProducerAccountGroup {
  return profile.accountGroup ?? producerAccountGroupForCompanyType(profile.companyType);
}

/**
 * The groups Edit profile offers (contract §5.2, Agreed changes). The server
 * no longer refuses a group change that flips `entityType`, but a verified
 * producer would lose the badge, so once verified the group is locked: only
 * the current one is offered. An unverified producer may pick any group.
 */
export function editableAccountGroups(input: {
  taxonomy: ProducerAccountTypeTaxonomyView;
  current: ProducerAccountGroup;
  verified: boolean;
}): ProducerAccountGroup[] {
  if (input.verified) return [input.current];
  return producerAccountGroupOrder(input.taxonomy);
}

/**
 * The copy key base of a group's title and subtitle: the set-2 group copy,
 * keyed by the group's `companyType` (the same four, contract §5.2).
 */
export function producerGroupCopyKey(group: ProducerAccountGroup): string {
  return `producerWizard.role.options.${PRODUCER_GROUP_COMPANY_TYPE[group]}`;
}
