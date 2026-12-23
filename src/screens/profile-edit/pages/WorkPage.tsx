import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Section, Stack } from '@/src/design/components';
import { FEAR_CHIPS, FEAR_CHIP_LABELS_EN, type FearChip } from '@/src/shared/taxonomy/attributes';
import type { ExternalCreditView } from '@/src/shared/dto/talent';

import { MultiChipRow, ToggleRow } from '../ChoiceFields';
import { ExternalCreditsEditor } from '../ExternalCreditsEditor';
import { FEAR_KEY } from '../look-labels';
import { ProfilePageFrame, useProfilePage } from '../useProfilePage';
import { SubEditorRows } from './SubEditorRows';

// =============================================================================
// Work & experience: work types, experience and preferences, training,
// recent brands and what the talent is not open to open their own editors;
// external work is added and removed in place (saved as each is added, as
// before); union membership (actors) and fears save with this page's Save.
// =============================================================================

const NO_FIELDS = [] as const;

export function WorkPage() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const api = useProfilePage<never>('work', {
    errorFields: NO_FIELDS,
    valuesOf: () => ({}) as Record<never, unknown>,
  });
  const { setForm } = api;
  // External credits change through their own endpoints, not this Save.
  const [credits, setCredits] = useState<ExternalCreditView[] | null>(null);

  const fearLabel = (chip: FearChip) =>
    t(`hub.opt.fears.${FEAR_KEY[chip]}`, { defaultValue: lang === 'en' ? FEAR_CHIP_LABELS_EN[chip] : chip });

  return (
    <ProfilePageFrame api={api}>
      {(form, profile, server) => (
        <>
          <SubEditorRows page="work" profile={profile} server={server} />

          <Section title={t('profile.external.title')}>
            <ExternalCreditsEditor
              credits={credits ?? profile.externalCredits}
              onChanged={setCredits}
              designFields={server.designFields}
            />
          </Section>

          <Section title={t('editProfile.work.more')}>
            <Stack gap={4}>
              {/* Union membership only makes sense for actors. */}
              {server.unionMember ? (
                <ToggleRow
                  label={t('hub.field.union')}
                  value={form.isUnionMember}
                  onChange={(v) => setForm((p) => ({ ...p, isUnionMember: v }))}
                  yesLabel={t('hub.answer.yes')}
                  noLabel={t('hub.answer.no')}
                />
              ) : null}
              <MultiChipRow
                label={t('hub.field.fears')}
                helper={t('hub.field.fearsHelper')}
                values={FEAR_CHIPS}
                selected={form.fears}
                onToggle={(chip) =>
                  setForm((p) => ({
                    ...p,
                    fears: FEAR_CHIPS.filter((c) => (c === chip ? !p.fears.includes(c) : p.fears.includes(c))),
                  }))
                }
                labelFor={fearLabel}
              />
            </Stack>
          </Section>
        </>
      )}
    </ProfilePageFrame>
  );
}
