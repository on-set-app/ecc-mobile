import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PhoneField } from '@/src/components/PhoneField';
import {
  FieldError,
  Input,
  ListGroup,
  ListRow,
  OptionRow,
  Stack,
  Text,
} from '@/src/design/components';
import {
  WithPageIllustration,
  type PageIllustrationKind,
} from '@/src/design/illustrations/PageIllustration';
import { space } from '@/src/design/tokens';
import type { FormErrors } from '@/src/design/use-form-errors';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import type { ProducerProfileField } from '@/src/lib/producer-profile-form';
import {
  IDENTITY_REQUIREMENT_ID,
  producerRequirements,
  type ProducerRequirement,
} from '@/src/lib/producer-verification';
import { LocationField } from '@/src/screens/location/LocationField';
import { ProducerLogoRow } from '@/src/screens/producer/ProducerLogoRow';
import { FieldLabel } from '@/src/screens/profile-edit/EditSection';
import { SocialLinksEditor, type SocialRawMap } from '@/src/screens/profile-edit/SocialLinksEditor';
import {
  PRODUCER_ABOUT_MAX,
  PRODUCER_CONTACT_NAME_MAX,
  PRODUCER_JOB_TITLE_MAX,
  PRODUCER_EDITABLE_SOCIAL_PLATFORMS,
} from '@/src/shared/dto/producer';
import {
  ProducerAccountGroups,
  ProducerEntityTypes,
  type ProducerAccountGroup,
  type ProducerEntityType,
} from '@/src/shared/enums';
import type { ProducerAccountTypeView } from '@/src/shared/taxonomy/producer-account-types';

import type { PatchProducerForm, ProducerOnboardingForm } from './form';
import { ProducerGroupCards } from './ProducerGroupCards';

/** The longest company or trading name the server takes. */
const COMPANY_NAME_MAX = 120;

// =============================================================================
// The steps of producer sign-up (round 4 set 2, PLAN decision 4; set 3
// contract §5.3): group → type → profile → verification. The screen that walks them, saves the
// profile and decides where the wizard ends is app/producer-onboarding.tsx.
// =============================================================================

// Step header — the same art + title1 + callout hierarchy as the talent
// wizard; each step brings its own illustration (decision 11).
function StepHeader({
  kind,
  title,
  subtitle,
}: {
  kind: PageIllustrationKind;
  title: string;
  subtitle: string;
}) {
  return (
    <WithPageIllustration kind={kind}>
      <Stack gap={1}>
        <Text variant="title1" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="callout" tone="secondary">
          {subtitle}
        </Text>
      </Stack>
    </WithPageIllustration>
  );
}

// =============================================================================
// Step 1 — Group: Production company, Brand, Agency or Independent
// professional, as account-type cards. The last one is a person, not a
// company, and says so.
// =============================================================================
export function GroupStep({
  form,
  groups,
  onSelect,
}: {
  form: ProducerOnboardingForm;
  groups: readonly ProducerAccountGroup[];
  onSelect: (group: ProducerAccountGroup) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={6}>
      <StepHeader
        kind="megaphone"
        title={t('producerWizard.role.title')}
        subtitle={t('producerWizard.role.subtitle')}
      />
      <ProducerGroupCards groups={groups} selected={form.group} onSelect={onSelect} />
    </Stack>
  );
}

// =============================================================================
// Step 2 — Type (round 4 set 3): the group's types that can be picked now.
// Only shown when there are several; the screen skips it otherwise.
// =============================================================================
export function TypeStep({
  form,
  types,
  lang,
  onSelect,
  error,
}: {
  form: ProducerOnboardingForm;
  types: readonly ProducerAccountTypeView[];
  lang: 'en' | 'ar';
  onSelect: (key: string) => void;
  /** Shown under the list, e.g. the type picked was archived meanwhile. */
  error?: string;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={6}>
      <StepHeader
        kind="director-chair"
        title={t('producerWizard.accountType.title')}
        subtitle={t('producerWizard.accountType.subtitle')}
      />
      <Stack gap={2}>
        <Stack gap={3} accessibilityRole="radiogroup">
          {types.map((type) => (
            <OptionRow
              key={type.key}
              title={type.label[lang]}
              selected={form.accountTypeKey === type.key}
              onPress={() => onSelect(type.key)}
            />
          ))}
        </Stack>
        {error ? <FieldError message={error} /> : null}
      </Stack>
    </Stack>
  );
}

// =============================================================================
// Step 3 — Profile (contract §5.3): name, the contact person (organisations),
// mobile number and location; then the optional logo, about, website and
// social links. A server without the set-3 fields (legacy) gets the set-2
// step: no contact person, about or social links.
// =============================================================================
export function ProfileStep({
  form,
  patch,
  formErrors,
  contactPerson,
  extras,
}: {
  form: ProducerOnboardingForm;
  patch: PatchProducerForm;
  formErrors: FormErrors<ProducerProfileField>;
  /** Ask for the contact person and job title (an organisation, set 3). */
  contactPerson: boolean;
  /** Offer about and social links (set 3). */
  extras: boolean;
}) {
  const { t } = useTranslation();

  const isIndividual = form.group === ProducerAccountGroups.INDEPENDENT;
  const nameLabel = isIndividual
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');
  const namePlaceholder = isIndividual
    ? t('producerWizard.identity.freelanceNamePlaceholder')
    : t('producerWizard.identity.companyNamePlaceholder');

  return (
    <Stack gap={6}>
      <StepHeader
        kind="director-chair"
        title={t('producerWizard.profile.title')}
        subtitle={t('producerWizard.profile.subtitle')}
      />

      <Input
        label={nameLabel}
        placeholder={namePlaceholder}
        value={form.companyName}
        onChangeText={(v) => patch('companyName', v)}
        ref={formErrors.inputRef('companyName')}
        onBlur={() => formErrors.blur('companyName')}
        maxLength={COMPANY_NAME_MAX}
        autoCapitalize="words"
        error={formErrors.errorFor('companyName')}
      />

      {contactPerson ? <ContactPersonFields form={form} patch={patch} formErrors={formErrors} /> : null}

      <PhoneField
        ref={formErrors.inputRef('phone')}
        value={form.phone}
        onChange={(digits) => patch('phone', digits)}
        onBlur={() => formErrors.blur('phone')}
        error={formErrors.errorFor('phone')}
      />

      {/* Round 2 (decision 5): governorate, then city, in one sheet. */}
      <View ref={formErrors.fieldRef('location')} collapsable={false}>
        <LocationField
          mode={LOCATION_PICK_MODES.CITY}
          label={t('producerWizard.profile.location')}
          value={form.governorate ? { governorate: form.governorate, city: form.city } : null}
          onChange={(picked) => {
            patch('governorate', picked.governorate);
            patch('city', picked.city);
          }}
          error={formErrors.errorFor('location')}
        />
      </View>

      <Stack gap={4}>
        <Text variant="headline" accessibilityRole="header">
          {t('producerWizard.extras.title')}
        </Text>
        {/* The logo uploads once the profile exists (the presign needs it). */}
        <ProducerLogoRow
          name={form.companyName}
          logoUrl={null}
          deferred={{ uri: form.logoUri, onChange: (uri) => patch('logoUri', uri) }}
        />
        {extras ? <AboutField form={form} patch={patch} formErrors={formErrors} /> : null}
        <Input
          label={t('producerWizard.presence.website')}
          placeholder={t('producerWizard.presence.websitePlaceholder')}
          value={form.website}
          onChangeText={(v) => patch('website', v)}
          ref={formErrors.inputRef('website')}
          onBlur={() => formErrors.blur('website')}
          helper={t('producerWizard.presence.websiteHelper')}
          autoCapitalize="none"
          keyboardType="url"
          error={formErrors.errorFor('website')}
        />
        {extras ? (
          <View ref={formErrors.fieldRef('socialLinks')} collapsable={false} style={{ gap: space[2] }}>
            <FieldLabel>{t('producerWizard.social.label')}</FieldLabel>
            <SocialLinksEditor
              value={form.socialRaw as SocialRawMap}
              onChange={(next) => patch('socialRaw', next)}
              platforms={PRODUCER_EDITABLE_SOCIAL_PLATFORMS}
              note={t('producerWizard.social.note')}
            />
            {formErrors.errorFor('socialLinks') ? (
              <FieldError message={formErrors.errorFor('socialLinks') as string} />
            ) : null}
          </View>
        ) : null}
      </Stack>
    </Stack>
  );
}

/** Contact person and job title — seen by the producer and ON-SET only. */
function ContactPersonFields({
  form,
  patch,
  formErrors,
}: {
  form: ProducerOnboardingForm;
  patch: PatchProducerForm;
  formErrors: FormErrors<ProducerProfileField>;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={4}>
      <Input
        label={t('producerWizard.contact.name')}
        placeholder={t('producerWizard.contact.namePlaceholder')}
        value={form.contactName}
        onChangeText={(v) => patch('contactName', v)}
        ref={formErrors.inputRef('contactName')}
        onBlur={() => formErrors.blur('contactName')}
        maxLength={PRODUCER_CONTACT_NAME_MAX}
        autoCapitalize="words"
        textContentType="name"
        error={formErrors.errorFor('contactName')}
      />
      <Input
        label={t('producerWizard.contact.jobTitle')}
        placeholder={t('producerWizard.contact.jobTitlePlaceholder')}
        value={form.jobTitle}
        onChangeText={(v) => patch('jobTitle', v)}
        ref={formErrors.inputRef('jobTitle')}
        onBlur={() => formErrors.blur('jobTitle')}
        maxLength={PRODUCER_JOB_TITLE_MAX}
        autoCapitalize="sentences"
        textContentType="jobTitle"
        helper={t('producerWizard.contact.helper')}
        error={formErrors.errorFor('jobTitle')}
      />
    </Stack>
  );
}

function AboutField({
  form,
  patch,
  formErrors,
}: {
  form: ProducerOnboardingForm;
  patch: PatchProducerForm;
  formErrors: FormErrors<ProducerProfileField>;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={2}>
      <Input
        label={t('producerWizard.about.label')}
        placeholder={t('producerWizard.about.placeholder')}
        value={form.about}
        onChangeText={(v) => patch('about', v.slice(0, PRODUCER_ABOUT_MAX))}
        ref={formErrors.inputRef('about')}
        onBlur={() => formErrors.blur('about')}
        multiline
        maxLength={PRODUCER_ABOUT_MAX}
        error={formErrors.errorFor('about')}
      />
      <Text variant="footnote" tone="tertiary" align="end" tabular>
        {t('wizard.bio.counter', { current: form.about.length, max: PRODUCER_ABOUT_MAX })}
      </Text>
    </Stack>
  );
}

// =============================================================================
// Step 3 — Verification: what this kind of account is verified with. Nothing
// is filed here; "Start verification" and "Later" are the screen's two
// buttons. The one sentence that must not be missed — the first project
// can't go live until verification is approved — sits under the list.
// =============================================================================
export function VerificationStep({ entityType }: { entityType: ProducerEntityType }) {
  const { t } = useTranslation();
  const requirements = producerRequirements(entityType);
  const required = requirements.filter((r) => r.required);
  const optional = requirements.filter((r) => !r.required);
  return (
    <Stack gap={6}>
      <StepHeader
        kind="production-papers"
        title={t('producerWizard.verification.title')}
        subtitle={t(
          entityType === ProducerEntityTypes.INDIVIDUAL
            ? 'producerWizard.verification.subtitleIndividual'
            : 'producerWizard.verification.subtitleCompany',
        )}
      />
      <RequirementList header={t('verification.status.sections.required')} items={required} />
      {optional.length > 0 ? (
        <RequirementList header={t('verification.status.sections.optional')} items={optional} />
      ) : null}
      <Text variant="callout">{t('producerWizard.verification.goLiveNote')}</Text>
    </Stack>
  );
}

function RequirementList({ header, items }: { header: string; items: ProducerRequirement[] }) {
  const { t } = useTranslation();
  return (
    <ListGroup header={header}>
      {items.map((item) => {
        const base =
          item.id === IDENTITY_REQUIREMENT_ID
            ? 'verifyProducer.requirements.IDENTITY'
            : `verifyProducer.kinds.${item.id}`;
        return <ListRow key={item.id} title={t(`${base}.title`)} subtitle={t(`${base}.subtitle`)} />;
      })}
    </ListGroup>
  );
}
