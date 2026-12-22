import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import {
  Button,
  FieldError,
  FormMessage,
  Surface,
  Text,
  TickBox,
  useToast,
} from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { GUARDIAN_SETUP_ROUTE } from '@/src/lib/auth-routes';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { isGuardianSetupRequired } from '@/src/lib/guardian-minors';
import type { TalentBasicsDraft } from '@/src/lib/onboarding-progress';
import { createTalentProfile } from '@/src/lib/talent-client';
import { buildCreateTalentProfile, talentBasicsReady } from '@/src/lib/talent-setup-form';
import { SETUP_TALENT_CATEGORIES, displayTalentCategories, offeredCategories } from '@/src/lib/talent-types';
import { SetupNotice, SetupScreen } from '@/src/screens/setup/SetupParts';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { CreateTalentProfileInput } from '@/src/shared/dto/talent';
import type { TalentCategory } from '@/src/shared/enums';
import { categoryLabel } from '@/src/shared/taxonomy/categories';
import { clearFunnel, getFunnel, patchFunnel } from '@/src/store/funnel';
import { refreshPublicFeatures } from '@/src/store/public-features';
import { useTalentTypesServer } from '@/src/store/talent-types';
import { markProfilePresent } from '@/src/store/session';

import { useProfileReferral } from './useProfileReferral';

// =============================================================================
// Talent setup, step 2 — "What do you do?" (the design's talentTypes).
// -----------------------------------------------------------------------------
// One glass card of tick rows, Continue, and the notice under it. The list
// is SETUP_TALENT_CATEGORIES (src/lib/talent-types.ts): the one constant to
// change when the taxonomy moves. Every tap is kept in the sign-up draft, so
// leaving and coming back keeps the picks.
//
// Continue creates the profile (POST /talents/me) with the Basics answers
// and the picks: the server needs a category, and the portfolio's uploads
// need a profile. Just before it, the code from the basics step's Referral
// code field goes with POST /auth/account-type (useProfileReferral). The
// refusals stay here: a refused or asked-for code shows the Referral code
// field above Continue with the reason under it; a
// refusal no field on this step owns is the one form message. Errors go
// through useFormErrors, as on every form: no pick is said under the card.
// =============================================================================

const CATEGORIES_FIELDS = ['categories'] as const;
type CategoriesField = (typeof CATEGORIES_FIELDS)[number];

interface CategoriesStepProps {
  basics: TalentBasicsDraft;
  onBack: () => void;
  /** Basics are no longer complete (an old draft): go back and finish them. */
  onBasicsIncomplete: () => void;
  onDone: () => void;
}

export function CategoriesStep({ basics, onBack, onBasicsIncomplete, onDone }: CategoriesStepProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const referral = useProfileReferral(lang, scrollRef);
  const [picked, setPicked] = useState<TalentCategory[]>([]);
  // The five (SETUP_TALENT_CATEGORIES), narrowed to what an older server
  // takes (src/lib/talent-types.ts, offeredCategories).
  const offered = offeredCategories(useTalentTypesServer()).filter((value) => SETUP_TALENT_CATEGORIES.includes(value));
  const [stageName, setStageName] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getFunnel().then((funnel) => {
      if (cancelled) return;
      setStageName(funnel.stageName);
      // Only what this step offers. A draft from an older build may hold a
      // value the five fold away (FASHION_MODEL → Model, EXTRA → Actor): it is
      // restored as that row; anything else is dropped.
      setPicked(displayTalentCategories(funnel.categories).filter((value) => SETUP_TALENT_CATEGORIES.includes(value)));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const errors: FieldErrorMap<CategoriesField> = {};
  if (picked.length === 0) errors.categories = t('setup.categories.errors.none');
  const form = useFormErrors({ order: CATEGORIES_FIELDS, errors, values: { categories: picked }, scrollRef });
  // The one form message (a new one is scrolled to and read out).
  const say = form.setMessage;

  const toggle = (value: TalentCategory) => {
    setPicked((prev) => {
      const next = prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value];
      void patchFunnel({ categories: next });
      return next;
    });
  };

  const onContinue = async () => {
    if (saving) return;
    if (!form.validate()) return;
    if (!referral.validate()) return;
    if (!talentBasicsReady(basics)) {
      onBasicsIncomplete();
      return;
    }
    const parsed = CreateTalentProfileInput.safeParse(
      buildCreateTalentProfile({ basics, categories: picked, stageName }),
    );
    if (!parsed.success) {
      // Basics are checked before this step, so only an unexpected issue
      // gets here; it is said once above Continue.
      const { orphans } = issuesToFieldErrors(parsed.error.issues, t, { fields: [] as const });
      say(orphanMessage(orphans));
      return;
    }
    setSaving(true);
    say(null);
    try {
      const created = await referral.create(() => createTalentProfile(parsed.data));
      if (created.kind === 'stopped') {
        // The field says why; only a refusal about the account goes above Continue.
        say(created.formKey ? t(created.formKey) : null);
        return;
      }
      await finish();
    } catch (err) {
      // B7: 409 GUARDIAN_SETUP_REQUIRED — a guardian account makes its
      // child's profile by guardian setup (the switch is on, whatever this
      // device last read).
      if (isGuardianSetupRequired(err)) {
        void refreshPublicFeatures({ force: true });
        router.replace(GUARDIAN_SETUP_ROUTE as never);
        return;
      }
      // 409 — the profile already exists (a create whose answer was lost, or
      // another device): the profile is there, so the setup goes on.
      if (err instanceof ApiError && err.status === 409) {
        await finish();
        return;
      }
      // A refusal about the answers: none of its fields is on this step.
      const mapped = err instanceof ApiError ? serverErrorToFormErrors(err, t, { fields: [] as const }) : null;
      if (mapped?.message) {
        say(mapped.message);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'setup.categories.errors.submit' }));
    } finally {
      setSaving(false);
    }
  };

  const finish = async () => {
    // The profile now holds the sign-up draft's names and picks.
    await clearFunnel();
    markProfilePresent();
    onDone();
  };

  const noneError = form.errorFor('categories');

  return (
    <SetupScreen title={t('setup.categories.title')} onBack={onBack} scrollRef={scrollRef}>
      <Text variant="callout" tone="secondary">
        {t('setup.categories.sub')}
      </Text>
      <View ref={form.fieldRef('categories')} collapsable={false} style={{ gap: 6 }}>
        <Surface glass padding={4} accessibilityRole="list">
          {offered.map((value) => (
            <TickBox
              key={value}
              label={categoryLabel(value, lang)}
              checked={picked.includes(value)}
              onToggle={() => toggle(value)}
              disabled={saving}
            />
          ))}
        </Surface>
        {noneError ? <FieldError ref={form.errorRef('categories')} message={noneError} /> : null}
      </View>
      <ReferralCodeField field={referral.field} disabled={saving} />
      <FormMessage ref={form.messageRef()} message={form.message} />
      <Button
        label={t('common.continue')}
        variant="primary"
        size="lg"
        fullWidth
        loading={saving}
        onPress={() => void onContinue()}
      />
      <SetupNotice>{t('setup.categories.notice')}</SetupNotice>
    </SetupScreen>
  );
}
