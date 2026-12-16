import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Chip, FieldError, Stack, Surface, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { dismissTalentPrompt, updateTalentProfile } from '@/src/lib/talent-client';
import {
  addVoiceActing,
  answerModelingKind,
  MODELING_KIND_OPTIONS,
  visibleTalentPrompts,
} from '@/src/lib/talent-types';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ModelingTalentCategory, TalentPrompt } from '@/src/shared/enums';

// =============================================================================
// One-time prompts on Today (round 4 set 3, B1; SET3-CONTRACT §1.3).
// -----------------------------------------------------------------------------
//   MODELING_KIND     — the talent still holds MODEL: "which kind of
//                       modeling?" Answered by PATCH /talents/me with MODEL
//                       replaced by the chosen types.
//   VOICE_ACTING_BACK — voice acting is a type again: add it? Answered by
//                       PATCH adding VOICE_OVER.
// "Not now" is the dismiss endpoint, stored server-side so the card is gone
// on every device. In-app only: no push, no bell row. A plain card with the
// screen's tinted (not primary) action, so the offer banner keeps the one
// primary button. Errors sit in the card, under its actions.
// =============================================================================

type Busy = 'answer' | 'dismiss' | null;

export function TalentPromptCards({
  profile,
  onProfile,
  onDismissed,
}: {
  profile: TalentPublicView;
  /** The PATCH answer: the fresh own profile (its pendingPrompts cleared). */
  onProfile: (next: TalentPublicView) => void;
  onDismissed: (prompt: TalentPrompt) => void;
}) {
  const prompts = visibleTalentPrompts(profile);
  if (prompts.length === 0) return null;
  return (
    <Stack gap={3}>
      {prompts.map((prompt) => (
        <PromptCard
          key={prompt}
          prompt={prompt}
          profile={profile}
          onProfile={onProfile}
          onDismissed={onDismissed}
        />
      ))}
    </Stack>
  );
}

function PromptCard({
  prompt,
  profile,
  onProfile,
  onDismissed,
}: {
  prompt: TalentPrompt;
  profile: TalentPublicView;
  onProfile: (next: TalentPublicView) => void;
  onDismissed: (prompt: TalentPrompt) => void;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<ModelingTalentCategory[]>([]);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const isModeling = prompt === 'MODELING_KIND';

  const toggle = (type: ModelingTalentCategory) => {
    setError(null);
    setChosen((prev) => (prev.includes(type) ? prev.filter((v) => v !== type) : [...prev, type]));
  };

  const answer = async () => {
    if (busy) return;
    const categories = isModeling
      ? answerModelingKind(profile.categories, chosen)
      : addVoiceActing(profile.categories);
    if (!categories) {
      setError(t('home.prompts.modelingKind.pickOne'));
      return;
    }
    setBusy('answer');
    setError(null);
    try {
      onProfile(await updateTalentProfile({ categories }));
    } catch (err) {
      setError(apiErrorCopy(err, t, { fallbackKey: 'home.prompts.saveError' }));
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async () => {
    if (busy) return;
    setBusy('dismiss');
    setError(null);
    try {
      await dismissTalentPrompt(prompt);
      onDismissed(prompt);
    } catch (err) {
      setError(apiErrorCopy(err, t, { fallbackKey: 'common.errorGeneric' }));
    } finally {
      setBusy(null);
    }
  };

  const copy = isModeling ? 'home.prompts.modelingKind' : 'home.prompts.voiceActing';

  return (
    <Surface accessibilityRole="summary" style={{ gap: space[3] }}>
      <View style={{ gap: space[1] }}>
        <Text variant="headline" accessibilityRole="header">
          {t(`${copy}.title`)}
        </Text>
        <Text variant="subhead" tone="secondary">
          {t(`${copy}.body`)}
        </Text>
      </View>
      {isModeling ? (
        <View
          accessibilityRole="list"
          accessibilityLabel={t('home.prompts.modelingKind.optionsA11y')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
        >
          {MODELING_KIND_OPTIONS.map((type) => (
            <Chip
              key={type}
              size="sm"
              label={t(`wizard.categories.options.${type}`)}
              selected={chosen.includes(type)}
              onPress={() => toggle(type)}
            />
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        <Button
          label={t(`${copy}.cta`)}
          variant="tinted"
          size="md"
          loading={busy === 'answer'}
          disabled={busy === 'dismiss'}
          onPress={() => void answer()}
        />
        <Button
          label={t('home.prompts.notNow')}
          variant="ghost"
          size="md"
          loading={busy === 'dismiss'}
          disabled={busy === 'answer'}
          accessibilityHint={t('home.prompts.notNowHint')}
          onPress={() => void dismiss()}
        />
      </View>
      {error ? <FieldError message={error} /> : null}
    </Surface>
  );
}
