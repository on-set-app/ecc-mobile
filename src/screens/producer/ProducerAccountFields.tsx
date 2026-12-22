import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FieldError, Input, OptionRow, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { FormErrors } from '@/src/design/use-form-errors';
import { editableProducerGroups } from '@/src/lib/producer-onboarding-flow';
import {
  accountGroupEntityType,
  activeAccountTypes,
  editableAccountGroups,
} from '@/src/lib/producer-account-types';
import { producerGroupCopyKey } from '@/src/screens/producer-onboarding/ProducerGroupCards';
import { FieldLabel } from '@/src/screens/profile-edit/EditSection';
import { SocialLinksEditor, type SocialRawMap } from '@/src/screens/profile-edit/SocialLinksEditor';
import {
  PRODUCER_ABOUT_MAX,
  PRODUCER_CONTACT_NAME_MAX,
  PRODUCER_JOB_TITLE_MAX,
  PRODUCER_EDITABLE_SOCIAL_PLATFORMS,
} from '@/src/shared/dto/producer';
import type {
  ProducerAccountGroup,
  ProducerCompanyType,
  ProducerEntityType,
  SocialPlatform,
} from '@/src/shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '@/src/shared/taxonomy/producer-account-types';

// =============================================================================
// Edit company profile — the round 4 set 3 parts (contract §5.1/§5.2), kept
// out of app/producer-profile-edit.tsx: the account group and type, the
// contact person, about and social links.
//
// The group is locked once the producer is verified: the server would take
// a change that flips the entity type, but the verified badge would go
// (Agreed changes), so the app doesn't offer it and says why. The type can
// still change within the group.
// =============================================================================

/** One field per portfolio link box (B3b), so an error sits under its own link. */
export const PORTFOLIO_LINK_FIELDS = [
  'portfolioLink0',
  'portfolioLink1',
  'portfolioLink2',
  'portfolioLink3',
  'portfolioLink4',
] as const;

export type PortfolioLinkField = (typeof PORTFOLIO_LINK_FIELDS)[number];

/** The form's fields in screen order, so the first error is the topmost. */
export const PRODUCER_EDIT_FIELDS = [
  'companyName',
  'accountType',
  'website',
  'contactName',
  'jobTitle',
  'foundedYear',
  'portfolioLinks',
  ...PORTFOLIO_LINK_FIELDS,
  // EG: the governorate and city picker. Elsewhere (B3b): two text fields.
  'location',
  'governorate',
  'city',
  'about',
  'socialLinks',
] as const;

export type ProducerEditField = (typeof PRODUCER_EDIT_FIELDS)[number];

export function AccountGroupAndType({
  taxonomy,
  lang,
  group,
  originalGroup,
  accountTypeKey,
  verified,
  onGroup,
  onType,
  formErrors,
}: {
  taxonomy: ProducerAccountTypeTaxonomyView;
  lang: 'en' | 'ar';
  group: ProducerAccountGroup;
  originalGroup: ProducerAccountGroup;
  accountTypeKey: string | null;
  verified: boolean;
  onGroup: (group: ProducerAccountGroup) => void;
  onType: (key: string) => void;
  formErrors: FormErrors<ProducerEditField>;
}) {
  const { t } = useTranslation();
  const groups = editableAccountGroups({ taxonomy, current: originalGroup, verified });
  const types = activeAccountTypes(taxonomy, group);
  const flips = accountGroupEntityType(taxonomy, group) !== accountGroupEntityType(taxonomy, originalGroup);
  const footnote = verified
    ? t('profile.producer.groupLockedVerified')
    : flips
      ? t('profile.producer.groupChangeNote')
      : null;
  return (
    <Stack gap={6}>
      <Stack gap={2} accessibilityRole="radiogroup">
        <FieldLabel>{t('profile.editSections.role')}</FieldLabel>
        {groups.map((g) => (
          <OptionRow
            key={g}
            title={t(`${producerGroupCopyKey(g)}.title`)}
            subtitle={t(`${producerGroupCopyKey(g)}.subtitle`)}
            selected={group === g}
            onPress={() => onGroup(g)}
            disabled={verified}
          />
        ))}
        {footnote ? (
          <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {footnote}
          </Text>
        ) : null}
      </Stack>

      {/* Only when there is a choice: one type is implied, as at sign-up. */}
      {types.length > 1 ? (
        <View ref={formErrors.fieldRef('accountType')} collapsable={false} style={{ gap: space[2] }}>
          <FieldLabel>{t('profile.producer.accountType')}</FieldLabel>
          <Stack gap={2} accessibilityRole="radiogroup">
            {types.map((type) => (
              <OptionRow
                key={type.key}
                title={type.label[lang]}
                selected={accountTypeKey === type.key}
                onPress={() => onType(type.key)}
              />
            ))}
          </Stack>
          {formErrors.errorFor('accountType') ? (
            <FieldError message={formErrors.errorFor('accountType') as string} />
          ) : null}
        </View>
      ) : formErrors.errorFor('accountType') ? (
        <FieldError message={formErrors.errorFor('accountType') as string} />
      ) : null}
    </Stack>
  );
}

/** Contact person and job title — organisations; the producer and ON-SET only. */
export function ContactPersonInputs({
  contactName,
  jobTitle,
  onChange,
  formErrors,
}: {
  contactName: string;
  jobTitle: string;
  onChange: (patch: { contactName?: string; jobTitle?: string }) => void;
  formErrors: FormErrors<ProducerEditField>;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={4}>
      <Input
        label={t('producerWizard.contact.name')}
        placeholder={t('producerWizard.contact.namePlaceholder')}
        value={contactName}
        onChangeText={(v) => onChange({ contactName: v })}
        ref={formErrors.inputRef('contactName')}
        onBlur={() => formErrors.blur('contactName')}
        error={formErrors.errorFor('contactName')}
        maxLength={PRODUCER_CONTACT_NAME_MAX}
        autoCapitalize="words"
        textContentType="name"
      />
      <Input
        label={t('producerWizard.contact.jobTitle')}
        placeholder={t('producerWizard.contact.jobTitlePlaceholder')}
        value={jobTitle}
        onChangeText={(v) => onChange({ jobTitle: v })}
        ref={formErrors.inputRef('jobTitle')}
        onBlur={() => formErrors.blur('jobTitle')}
        error={formErrors.errorFor('jobTitle')}
        maxLength={PRODUCER_JOB_TITLE_MAX}
        textContentType="jobTitle"
        helper={t('producerWizard.contact.helper')}
      />
    </Stack>
  );
}

export function AboutAndSocialInputs({
  about,
  socialRaw,
  onAbout,
  onSocial,
  formErrors,
}: {
  about: string;
  socialRaw: Partial<Record<SocialPlatform, string>>;
  onAbout: (value: string) => void;
  onSocial: (next: Partial<Record<SocialPlatform, string>>) => void;
  formErrors: FormErrors<ProducerEditField>;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <Input
          label={t('producerWizard.about.label')}
          placeholder={t('producerWizard.about.placeholder')}
          value={about}
          onChangeText={(v) => onAbout(v.slice(0, PRODUCER_ABOUT_MAX))}
          ref={formErrors.inputRef('about')}
          onBlur={() => formErrors.blur('about')}
          error={formErrors.errorFor('about')}
          multiline
          maxLength={PRODUCER_ABOUT_MAX}
        />
        <Text variant="footnote" tone="tertiary" align="end" tabular>
          {t('wizard.bio.counter', { current: about.length, max: PRODUCER_ABOUT_MAX })}
        </Text>
      </Stack>
      <View ref={formErrors.fieldRef('socialLinks')} collapsable={false} style={{ gap: space[2] }}>
        <FieldLabel>{t('producerWizard.social.label')}</FieldLabel>
        <SocialLinksEditor
          value={socialRaw as SocialRawMap}
          onChange={onSocial}
          platforms={PRODUCER_EDITABLE_SOCIAL_PLATFORMS}
          note={t('producerWizard.social.note')}
        />
        {formErrors.errorFor('socialLinks') ? (
          <FieldError message={formErrors.errorFor('socialLinks') as string} />
        ) : null}
      </View>
    </Stack>
  );
}

/** The set-2 group list: within the account's entity type only. */
export function LegacyGroupPicker({
  entityType,
  companyType,
  onPick,
}: {
  entityType: ProducerEntityType | null;
  companyType: ProducerCompanyType;
  onPick: (companyType: ProducerCompanyType) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={2}>
      <FieldLabel>{t('profile.editSections.role')}</FieldLabel>
      {editableProducerGroups(entityType).map((ct) => (
        <OptionRow
          key={ct}
          title={t(`producerWizard.role.options.${ct}.title`)}
          subtitle={t(`producerWizard.role.options.${ct}.subtitle`)}
          selected={companyType === ct}
          onPress={() => onPick(ct)}
        />
      ))}
      {/* Round 4 set 2: a group of the other entity type is not offered
          (that server refuses the change); say why. */}
      {entityType ? (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t(`profile.producer.groupLocked.${entityType}`)}
        </Text>
      ) : null}
    </Stack>
  );
}
