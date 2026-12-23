import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FieldError, Input, Section, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import type { FieldErrorMap } from '@/src/lib/form-errors';
import { TALENT_BIO_MAX } from '@/src/shared/constants/talent';

import { SocialLinksEditor, invalidSocialPlatforms } from '../SocialLinksEditor';
import { ProfilePageFrame, useProfilePage } from '../useProfilePage';

// =============================================================================
// About & links: the bio (up to 500 characters) and the social links, every
// platform in one list. One Save for the page; links are seen by producers
// only after a booking is accepted (the note above the rows says so).
// =============================================================================

const FIELDS = ['bio', 'socialLinks'] as const;
type Field = (typeof FIELDS)[number];

/** The box stays 120 tall: 96 of text plus the field's 12 above and below. */
const BIO_INPUT_MIN_HEIGHT = 96;

export function AboutPage() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const api = useProfilePage<Field>('about', {
    errorFields: FIELDS,
    valuesOf: (form) => ({ bio: form.bio, socialLinks: form.socialRaw }),
    check: (form): FieldErrorMap<Field> => {
      const bad = invalidSocialPlatforms(form.socialRaw);
      if (bad.length === 0) return {};
      return {
        socialLinks: t('profile.errors.socialInvalid', {
          platform: bad
            .map((platform) => t(`profile.social.platform.${platform}`, { defaultValue: platform }))
            .join(lang === 'ar' ? '، ' : ', '),
        }),
      };
    },
  });
  const { formErrors, setForm } = api;

  return (
    <ProfilePageFrame api={api}>
      {(form) => (
        <>
          <Stack gap={2}>
            <Input
              label={t('editProfile.about.bio')}
              value={form.bio}
              onChangeText={(v) => setForm((p) => ({ ...p, bio: v.slice(0, TALENT_BIO_MAX) }))}
              ref={formErrors.inputRef('bio')}
              onBlur={() => formErrors.blur('bio')}
              error={formErrors.errorFor('bio')}
              placeholder={t('wizard.bio.placeholder')}
              multiline
              maxLength={TALENT_BIO_MAX}
              textAlignVertical="top"
              style={{ minHeight: BIO_INPUT_MIN_HEIGHT }}
            />
            <Text variant="footnote" tone="tertiary" align="end" tabular>
              {t('wizard.bio.counter', { current: form.bio.length, max: TALENT_BIO_MAX })}
            </Text>
          </Stack>
          <Section title={t('profile.editSections.social')}>
            <View ref={formErrors.fieldRef('socialLinks')} collapsable={false} style={{ gap: space[2] }}>
              <SocialLinksEditor
                value={form.socialRaw}
                onChange={(next) => setForm((p) => ({ ...p, socialRaw: next }))}
              />
              {formErrors.errorFor('socialLinks') ? (
                <FieldError message={formErrors.errorFor('socialLinks') as string} />
              ) : null}
            </View>
          </Section>
        </>
      )}
    </ProfilePageFrame>
  );
}
