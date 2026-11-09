import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// ProfileFacts — the comp card's physical spec and logistics as ONE inset
// grouped list: label leading, value trailing, hairlines (DESIGN.md "no
// spec-sheet grids"). Replaces the old stats strip + 2-column grid of
// uppercase labels. Only filled facts render; the group hides when empty.
// Enum values localize through the same hub.opt.* vocabulary the
// complete-profile hub uses.
// =============================================================================

interface Fact {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export function ProfileFacts({ profile }: { profile: TalentPublicView }) {
  const { t } = useTranslation();

  const facts: Fact[] = [];
  const push = (key: string, label: string, value: string | null) => {
    if (value !== null && value !== '') facts.push({ key, label, value });
  };

  push(
    'height',
    t('profile.spec.height'),
    profile.heightCm !== null ? t('profile.spec.cm', { n: profile.heightCm }) : null,
  );
  push(
    'weight',
    t('profile.spec.weight'),
    profile.weightKg !== null ? t('profile.spec.kg', { n: profile.weightKg }) : null,
  );
  push(
    'clothing',
    t('profile.spec.clothing'),
    profile.clothingSize !== null
      ? t(`hub.opt.clothingSize.${profile.clothingSize}`, { defaultValue: profile.clothingSize })
      : null,
  );
  // Bare digits — an LTR island in both locales, no unit suffix needed.
  push('shoeSize', t('profile.spec.shoeSize'), profile.shoeSizeEu !== null ? String(profile.shoeSizeEu) : null);
  push(
    'skinTone',
    t('profile.spec.skinTone'),
    profile.skinTone !== null
      ? t(`hub.opt.skinTone.${profile.skinTone}`, { defaultValue: profile.skinTone })
      : null,
  );
  push(
    'eyeColor',
    t('profile.spec.eyeColor'),
    profile.eyeColor !== null
      ? t(`hub.opt.eyeColor.${profile.eyeColor}`, { defaultValue: profile.eyeColor })
      : null,
  );
  push(
    'hairColor',
    t('profile.spec.hairColor'),
    profile.hairColor !== null
      ? t(`hub.opt.hairColor.${profile.hairColor}`, { defaultValue: profile.hairColor })
      : null,
  );
  push(
    'hairType',
    t('profile.spec.hairType'),
    profile.hairTexture !== null
      ? t(`hub.opt.hairTexture.${profile.hairTexture}`, { defaultValue: profile.hairTexture })
      : null,
  );
  push('travel', t('profile.stats.travel'), profile.openToTravel ? t('profile.stats.travelYes') : null);

  if (facts.length === 0) return null;

  return (
    <ListGroup header={t('profile.sections.details')}>
      {facts.map((fact) => (
        <ListRow key={fact.key} kind="fact" title={fact.label} value={fact.value} />
      ))}
    </ListGroup>
  );
}
