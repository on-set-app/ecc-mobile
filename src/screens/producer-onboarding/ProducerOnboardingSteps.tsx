import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PhoneField } from '@/src/components/PhoneField';
import { Input, ListGroup, ListRow, OptionRow, Stack, Text } from '@/src/design/components';
import {
  WithPageIllustration,
  type PageIllustrationKind,
} from '@/src/design/illustrations/PageIllustration';
import type { FormErrors } from '@/src/design/use-form-errors';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import { PRODUCER_GROUP_ORDER } from '@/src/lib/producer-onboarding-flow';
import type { ProducerProfileField } from '@/src/lib/producer-profile-form';
import {
  IDENTITY_REQUIREMENT_ID,
  producerRequirements,
  type ProducerRequirement,
} from '@/src/lib/producer-verification';
import { LocationField } from '@/src/screens/location/LocationField';
import {
  ProducerCompanyTypes,
  ProducerEntityTypes,
  type ProducerEntityType,
} from '@/src/shared/enums';

import type { PatchProducerForm, ProducerOnboardingForm } from './form';

// =============================================================================
// The three steps of producer sign-up (round 4 set 2, PLAN decision 4):
// group → profile → verification. The screen that walks them, saves the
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
// professional. The last one is a person, not a company, and says so.
// =============================================================================
export function GroupStep({ form, patch }: { form: ProducerOnboardingForm; patch: PatchProducerForm }) {
  const { t } = useTranslation();
  return (
    <Stack gap={6}>
      <StepHeader
        kind="megaphone"
        title={t('producerWizard.role.title')}
        subtitle={t('producerWizard.role.subtitle')}
      />
      <Stack gap={3}>
        {PRODUCER_GROUP_ORDER.map((group) => (
          <OptionRow
            key={group}
            title={t(`producerWizard.role.options.${group}.title`)}
            subtitle={t(`producerWizard.role.options.${group}.subtitle`)}
            selected={form.companyType === group}
            onPress={() => patch('companyType', group)}
          />
        ))}
      </Stack>
    </Stack>
  );
}

// =============================================================================
// Step 2 — Profile: name, where, an optional link and the mobile number.
// =============================================================================
export function ProfileStep({
  form,
  patch,
  formErrors,
}: {
  form: ProducerOnboardingForm;
  patch: PatchProducerForm;
  formErrors: FormErrors<ProducerProfileField>;
}) {
  const { t } = useTranslation();

  const isIndividual = form.companyType === ProducerCompanyTypes.FREELANCE;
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
        maxLength={120}
        autoCapitalize="words"
        error={formErrors.errorFor('companyName')}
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

      <PhoneField
        ref={formErrors.inputRef('phone')}
        value={form.phone}
        onChange={(digits) => patch('phone', digits)}
        onBlur={() => formErrors.blur('phone')}
        error={formErrors.errorFor('phone')}
      />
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
