import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import {
  ProfileSections,
  type ProfileMode,
  type ProfileSection as SectionId,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { EmptyPrompt, InfoPills, ProfileCard, ProfileSection } from './ProfileBlocks';
import { PROFILE_HUB_ROUTE } from './profile-routes';
import { lookChangeLabel } from './profile-words';

// =============================================================================
// Commercial tab (ProfileCommercial board), with today's data: "Look changes
// I accept". The ready card, Natural photos (NATURAL shot type), "Brands in
// the last 12 months" (recentBrands) and "Not open to" (notOpenTo) join when
// the contract sends them.
// =============================================================================

interface Props {
  readonly profile: TalentPublicView;
  readonly mode: ProfileMode;
  readonly sections: readonly SectionId[];
}

export function CommercialTab({ profile, mode, sections }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const router = useRouter();
  const owner = mode === 'owner';
  const openHub = () => router.push(PROFILE_HUB_ROUTE as never);

  return (
    <View style={{ gap: space[6] }}>
      {sections.map((section) => {
        if (section !== ProfileSections.LookChanges) return null;
        const title = t('profile.sections.lookChanges');
        const labels = profile.lookChanges.map((value) => lookChangeLabel(t, value, lang));
        return (
          <ProfileSection
            key={section}
            title={title}
            edit={
              owner && labels.length > 0
                ? { onPress: openHub, accessibilityLabel: t('profile.editSectionA11y', { section: title }) }
                : undefined
            }
          >
            {labels.length > 0 ? (
              <ProfileCard>
                <InfoPills labels={labels} tone="accent" />
              </ProfileCard>
            ) : (
              <EmptyPrompt
                message={t('profile.empty.lookChanges')}
                actionLabel={t('profile.add.lookChanges')}
                onPress={openHub}
              />
            )}
          </ProfileSection>
        );
      })}
    </View>
  );
}
