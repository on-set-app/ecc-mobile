import { useTranslation } from 'react-i18next';
import Svg, { Circle, Path } from 'react-native-svg';

import { AccountTypeCard, FilmGlyph, PersonGlyph } from '@/src/components/AccountTypeCard';
import { Stack } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import {
  PRODUCER_GROUP_COMPANY_TYPE,
  type ProducerAccountGroup,
} from '@/src/shared/enums';

// =============================================================================
// The four producer group cards (round 4 set 3, contract §5.3 step 1) — the
// account-type card style (radio semantics, ink outline + filled check),
// one glyph per group. The copy is the set-2 group copy, keyed by the
// group's `companyType` (the same four, contract §5.2).
// =============================================================================

const GLYPH_SIZE = 20;
const GLYPH_STROKE = 1.8;

function PeopleGlyph({ color }: { color: string }) {
  return (
    <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
      <Circle cx={9} cy={8.5} r={3.2} stroke={color} strokeWidth={GLYPH_STROKE} />
      <Circle cx={16.5} cy={9.5} r={2.6} stroke={color} strokeWidth={GLYPH_STROKE} />
      <Path
        d="M3 19.5c.6-3 3-5 6-5s5.4 2 6 5M15 14.6c2.6 0 4.6 1.6 5.2 4.4"
        stroke={color}
        strokeWidth={GLYPH_STROKE}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function TagGlyph({ color }: { color: string }) {
  return (
    <Svg width={GLYPH_SIZE} height={GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"
        stroke={color}
        strokeWidth={GLYPH_STROKE}
        strokeLinejoin="round"
      />
      <Circle cx={8.2} cy={8.2} r={1.6} stroke={color} strokeWidth={GLYPH_STROKE} />
    </Svg>
  );
}

function GroupGlyph({ group }: { group: ProducerAccountGroup }) {
  const theme = useTheme();
  const color = theme.text.primary;
  switch (group) {
    case 'PRODUCTION_COMPANY':
      return <FilmGlyph color={color} />;
    case 'AGENCY':
      return <PeopleGlyph color={color} />;
    case 'BRAND':
      return <TagGlyph color={color} />;
    case 'INDEPENDENT':
      return <PersonGlyph color={color} />;
  }
}

/** The set-2 copy key base for a group. */
export function producerGroupCopyKey(group: ProducerAccountGroup): string {
  return `producerWizard.role.options.${PRODUCER_GROUP_COMPANY_TYPE[group]}`;
}

export function ProducerGroupCards({
  groups,
  selected,
  onSelect,
}: {
  groups: readonly ProducerAccountGroup[];
  selected: ProducerAccountGroup | null;
  onSelect: (group: ProducerAccountGroup) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={3} accessibilityRole="radiogroup">
      {groups.map((group) => (
        <AccountTypeCard
          key={group}
          kind="producer"
          glyph={<GroupGlyph group={group} />}
          title={t(`${producerGroupCopyKey(group)}.title`)}
          sub={t(`${producerGroupCopyKey(group)}.subtitle`)}
          selected={selected === group}
          onPress={() => onSelect(group)}
        />
      ))}
    </Stack>
  );
}
