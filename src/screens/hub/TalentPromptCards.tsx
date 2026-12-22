import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Chip, FieldError, Stack, Surface, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { dismissTalentPrompt, updateTalentProfile } from '@/src/lib/talent-client';
import { promptAnswer, promptsToShow } from '@/src/lib/talent-prompt-sync';
import { MODELING_KIND_OPTIONS } from '@/src/lib/talent-types';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import type { ModelingTalentCategory, TalentPrompt } from '@/src/shared/enums';
import { modelingKindLabel } from '@/src/screens/talent-profile/profile-words';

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
//
// Both answers PATCH the whole categories array, so only one request runs at
// a time: every card is disabled while any is in flight (a ref stops a
// double tap inside one frame), and each answer is built from the newest
// profile, never the copy a card rendered with (src/lib/talent-prompt-sync).
// =============================================================================

type Busy = { prompt: TalentPrompt; kind: 'answer' | 'dismiss' } | null;

export function TalentPromptCards({
  profile,
  resolved,
  onAnswered,
  onDismissed,
}: {
  profile: TalentPublicView;
  /** Prompts answered or dismissed this session (hidden whatever a snapshot says). */
  resolved: ReadonlySet<TalentPrompt>;
  /** The PATCH answer: the fresh own profile. */
  onAnswered: (prompt: TalentPrompt, next: TalentPublicView) => void;
  onDismissed: (prompt: TalentPrompt) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<Busy>(null);
  const [errors, setErrors] = useState<Partial<Record<TalentPrompt, string>>>({});
  const inFlight = useRef(false);
  // The newest profile: the prop as rendered, or a PATCH answer that landed
  // before the parent re-rendered.
  const latest = useRef(profile);
  useEffect(() => {
    latest.current = profile;
  }, [profile]);

  const setError = (prompt: TalentPrompt, message: string | null) =>
    setErrors((prev) => ({ ...prev, [prompt]: message ?? undefined }));

  const run = async (
    prompt: TalentPrompt,
    kind: 'answer' | 'dismiss',
    request: () => Promise<void>,
    fallbackKey: string,
  ) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy({ prompt, kind });
    setError(prompt, null);
    try {
      await request();
    } catch (err) {
      setError(prompt, apiErrorCopy(err, t, { fallbackKey }));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const answer = (prompt: TalentPrompt, chosen: readonly ModelingTalentCategory[]) => {
    if (inFlight.current) return;
    const categories = promptAnswer(prompt, latest.current.categories, chosen);
    if (!categories) {
      setError(prompt, t('home.prompts.modelingKind.pickOne'));
      return;
    }
    void run(
      prompt,
      'answer',
      async () => {
        const next = await updateTalentProfile({ categories });
        latest.current = next;
        onAnswered(prompt, next);
      },
      'home.prompts.saveError',
    );
  };

  const dismiss = (prompt: TalentPrompt) =>
    void run(
      prompt,
      'dismiss',
      async () => {
        await dismissTalentPrompt(prompt);
        onDismissed(prompt);
      },
      'common.errorGeneric',
    );

  const prompts = promptsToShow(profile, resolved);
  if (prompts.length === 0) return null;
  return (
    <Stack gap={3}>
      {prompts.map((prompt) => (
        <PromptCard
          key={prompt}
          prompt={prompt}
          busy={busy}
          error={errors[prompt] ?? null}
          onClearError={() => setError(prompt, null)}
          onAnswer={(chosen) => answer(prompt, chosen)}
          onDismiss={() => dismiss(prompt)}
        />
      ))}
    </Stack>
  );
}

function PromptCard({
  prompt,
  busy,
  error,
  onClearError,
  onAnswer,
  onDismiss,
}: {
  prompt: TalentPrompt;
  busy: Busy;
  error: string | null;
  onClearError: () => void;
  onAnswer: (chosen: readonly ModelingTalentCategory[]) => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<ModelingTalentCategory[]>([]);
  const isModeling = prompt === 'MODELING_KIND';
  const mine = busy?.prompt === prompt;

  const toggle = (type: ModelingTalentCategory) => {
    onClearError();
    setChosen((prev) => (prev.includes(type) ? prev.filter((v) => v !== type) : [...prev, type]));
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
              label={modelingKindLabel(t, type)}
              selected={chosen.includes(type)}
              disabled={busy !== null}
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
          loading={mine && busy?.kind === 'answer'}
          disabled={busy !== null && !(mine && busy.kind === 'answer')}
          onPress={() => onAnswer(chosen)}
        />
        <Button
          label={t('home.prompts.notNow')}
          variant="ghost"
          size="md"
          loading={mine && busy?.kind === 'dismiss'}
          disabled={busy !== null && !(mine && busy.kind === 'dismiss')}
          accessibilityHint={t('home.prompts.notNowHint')}
          onPress={onDismiss}
        />
      </View>
      {error ? <FieldError message={error} /> : null}
    </Surface>
  );
}
