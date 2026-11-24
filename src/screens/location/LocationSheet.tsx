import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, View } from 'react-native';

import { FormSheet, ListGroup, ListRow, SearchField, Text } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { cityLabel, governorateLabel, type LocationLang } from '@/src/lib/location-labels';
import {
  LOCATION_PICK_MODES,
  governorateSections,
  searchLocations,
  type LocationHit,
  type LocationPickMode,
  type LocationValue,
} from '@/src/lib/location-search';
import { MajorCities, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';

// =============================================================================
// LocationSheet — one picker for "where" (production round 2, decision 5).
// -----------------------------------------------------------------------------
// Replaces the governorate / city chip rows (27 chips behind "Show all", then
// a second row of cities) on sign-up, onboarding, the profile editors and the
// project's Dates & location step.
//
// The app's form sheet, held at full height so it does not jump as the list
// filters: a search field pinned under the bar, then the popular four and the
// other governorates as inset lists. In city mode a governorate drills into
// its cities — the bar's leading action turns into Back (DESIGN.md: Cancel on
// step 1, Back after) and the title names the governorate. In governorate
// mode the first tap is the answer.
//
// Search covers both scripts and every city, whatever governorate it is filed
// under; a city hit answers governorate + city in one tap. A tap commits, so
// there is no trailing verb — the way an iOS pick list works.
// =============================================================================

const CHECK_SIZE = 16;
const SEARCH_MAX_LENGTH = 60;

type SheetStep =
  | { readonly kind: 'governorates' }
  | { readonly kind: 'cities'; readonly governorate: EgyptGovernorate };

const ROOT_STEP: SheetStep = { kind: 'governorates' };

export interface LocationSheetProps {
  visible: boolean;
  mode: LocationPickMode;
  /** The current pick; its rows carry the checkmark. */
  value: LocationValue | null;
  /** Bar title on the governorate list (the city list shows the governorate). */
  title: string;
  onSelect: (value: LocationValue) => void;
  onCancel: () => void;
}

export function LocationSheet({ visible, mode, value, title, onSelect, onCancel }: LocationSheetProps) {
  const { t, i18n } = useTranslation();
  const lang: LocationLang = i18n.language === 'en' ? 'en' : 'ar';
  const [query, setQuery] = useState('');
  const [step, setStep] = useState<SheetStep>(ROOT_STEP);

  // Every open starts on the governorate list with an empty search. Reset on
  // the way IN (not out), so the closing slide never flashes another step.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setQuery('');
      setStep(ROOT_STEP);
    }
  }

  const cityMode = mode === LOCATION_PICK_MODES.CITY;

  const pickGovernorate = (governorate: EgyptGovernorate) => {
    if (!cityMode) {
      onSelect({ governorate, city: null });
      return;
    }
    Keyboard.dismiss();
    setStep({ kind: 'cities', governorate });
  };

  const pickCity = (governorate: EgyptGovernorate, city: string) => {
    onSelect({ governorate, city: cityMode ? city : null });
  };

  if (step.kind === 'cities') {
    const { governorate } = step;
    return (
      <FormSheet
        visible={visible}
        title={governorateLabel(governorate, lang)}
        onCancel={onCancel}
        leadingAction={{ label: t('common.back'), onPress: () => setStep(ROOT_STEP) }}
        fill
      >
        <ListGroup>
          {MajorCities[governorate].map((city) => {
            const selected = value?.governorate === governorate && value.city === city;
            return (
              <ListRow
                key={city}
                title={cityLabel(city, lang)}
                selected={selected}
                trailing={selected ? <SelectedMark /> : undefined}
                chevron={false}
                onPress={() => pickCity(governorate, city)}
              />
            );
          })}
        </ListGroup>
      </FormSheet>
    );
  }

  const searching = query.trim().length > 0;
  const hits = searching ? searchLocations(query, { lang, mode }) : [];
  const sections = governorateSections(lang);

  const governorateRow = (governorate: EgyptGovernorate, subtitle?: string) => {
    const selected = value?.governorate === governorate;
    return (
      <ListRow
        key={governorate}
        title={governorateLabel(governorate, lang)}
        subtitle={subtitle}
        selected={selected}
        trailing={selected ? <SelectedMark /> : undefined}
        chevron={cityMode}
        onPress={() => pickGovernorate(governorate)}
        accessibilityHint={cityMode ? t('locationSheet.drillHint') : undefined}
      />
    );
  };

  const hitRow = (hit: LocationHit) => {
    if (hit.kind === 'governorate') {
      return governorateRow(hit.governorate, t('locationSheet.governorateKind'));
    }
    const selected =
      cityMode && value?.governorate === hit.governorate && value.city === hit.city;
    return (
      <ListRow
        key={`${hit.governorate}/${hit.city}`}
        title={cityLabel(hit.city, lang)}
        subtitle={governorateLabel(hit.governorate, lang)}
        selected={selected}
        trailing={selected ? <SelectedMark /> : undefined}
        chevron={false}
        onPress={() => pickCity(hit.governorate, hit.city)}
      />
    );
  };

  return (
    <FormSheet
      visible={visible}
      title={title}
      onCancel={onCancel}
      fill
      header={
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('locationSheet.searchPlaceholder')}
          clearLabel={t('locationSheet.clearSearch')}
          maxLength={SEARCH_MAX_LENGTH}
        />
      }
    >
      {searching ? (
        hits.length > 0 ? (
          <ListGroup>{hits.map(hitRow)}</ListGroup>
        ) : (
          <Text
            variant="callout"
            tone="secondary"
            align="center"
            accessibilityLiveRegion="polite"
            style={{ paddingHorizontal: space[4], paddingTop: space[4] }}
          >
            {t('locationSheet.noResults', { query: query.trim() })}
          </Text>
        )
      ) : (
        <>
          <ListGroup header={t('locationSheet.popular')}>
            {sections.popular.map((g) => governorateRow(g))}
          </ListGroup>
          <ListGroup header={t('locationSheet.otherGovernorates')}>
            {sections.rest.map((g) => governorateRow(g))}
          </ListGroup>
        </>
      )}
    </FormSheet>
  );
}

/** The pick list's checkmark, in ink (ink does the selecting). Decorative: the row says "selected". */
function SelectedMark() {
  const theme = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <CheckGlyph size={CHECK_SIZE} color={theme.text.primary} />
    </View>
  );
}
