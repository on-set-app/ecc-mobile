import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Button,
  Chip,
  DateField,
  Disclosure,
  FormSheet,
  Input,
  ListGroup,
  ListRow,
  SearchField,
  Segment,
  Stack,
  Text,
  TickBox,
  ToggleSwitch,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { todayCalendarDay } from '@/src/lib/calendar-days';
import { joinList } from '@/src/lib/date-format';
import { governorateLabel } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES, searchLocations } from '@/src/lib/location-search';
import { numericInput } from '@/src/lib/numeric-input';
import { parseRangeInput, RANGE_INPUT_ERRORS, type RangeInputError } from '@/src/lib/role-look';
import type { TalentSearchCaps } from '@/src/lib/search-seams';
import {
  OPTION_KINDS,
  languageDialectGroups,
  searchSkillsAndLanguages,
  type OptionKind,
} from '@/src/lib/search-options';
import { SKILL_AUDIENCES } from '@/src/lib/skill-search';
import {
  clearTalentFilters,
  formatResultCount,
  talentFilterCount,
  togglePick,
  type TalentFilterState,
} from '@/src/lib/talent-search-filters';
import { offeredCategories, talentCategoryLabel } from '@/src/lib/talent-types';
import {
  TALENT_SEARCH_HEIGHT_MAX_CM,
  TALENT_SEARCH_HEIGHT_MIN_CM,
  TALENT_SEARCH_SKILLS_MAX,
} from '@/src/shared/dto/talent';
import {
  BodyBuildValues,
  DIALECT_PICKER_ORDER,
  GenderIdentityValues,
  HairColorValues,
  TalentSearchSortValues,
  type Dialect,
  type TalentSearchSort,
} from '@/src/shared/enums';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { pickableGroups } from '@/src/shared/taxonomy/skill-taxonomy';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// TalentSearchFilterSheet: "Filter talent", the producer's filter sheet (the
// approved search plan).
// -----------------------------------------------------------------------------
// Always in view at the top: City (a page of governorates), Talent type,
// Playing age and Gender. Then "Skills and languages", a row that opens a
// page inside the sheet with its own search, and "Appearance &
// availability", a disclosure that opens in place: height, build, hair
// colour, "Free on my dates" and "Has a showreel". The footer holds the gold
// "Apply filters" (with the live count once the server sends one) and
// "Clear filters"; the bar holds Cancel, or Back on an inner page.
//
// A control whose filter the server does not take yet is not drawn
// (TalentSearchCaps, src/lib/search-seams.ts). Lists hold one value until
// the server takes several.
//
// The draft re-seeds from `initial` each time the sheet opens, so chips
// removed on the screen behind are reflected on reopen.
// =============================================================================

const AGE_BOUNDS = { min: 13, max: 99 } as const;
const HEIGHT_BOUNDS = { min: TALENT_SEARCH_HEIGHT_MIN_CM, max: TALENT_SEARCH_HEIGHT_MAX_CM } as const;
/** Wait this long after the last change before asking for a count. */
const COUNT_DEBOUNCE_MS = 300;
const SEARCH_MAX_LENGTH = 60;

type Page = 'main' | 'city' | 'skills';

interface Props {
  visible: boolean;
  initial: TalentFilterState;
  caps: TalentSearchCaps;
  onApply: (filters: TalentFilterState) => void;
  onCancel: () => void;
  /**
   * How many talents a draft finds exactly, for the Apply label (seam: the
   * count route). Pass it only when the server has the route; null hides
   * the number.
   */
  countFor?: (draft: TalentFilterState) => Promise<number | null>;
}

const numText = (value: number | undefined): string => (value !== undefined ? String(value) : '');

export function TalentSearchFilterSheet({ visible, initial, caps, onApply, onCancel, countFor }: Props) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [draft, setDraft] = useState<TalentFilterState>(initial);
  const [page, setPage] = useState<Page>('main');
  const [query, setQuery] = useState('');
  const [ageMinText, setAgeMinText] = useState(() => numText(initial.ageMin));
  const [ageMaxText, setAgeMaxText] = useState(() => numText(initial.ageMax));
  const [heightMinText, setHeightMinText] = useState(() => numText(initial.heightMin));
  const [heightMaxText, setHeightMaxText] = useState(() => numText(initial.heightMax));
  // The newest count answer and the draft it counted.
  const [counted, setCounted] = useState<{ key: string; n: number | null } | null>(null);

  // Re-seed on the closed→open edge, during render (React's "storing
  // information from previous renders" pattern), not in an effect.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraft(initial);
      setPage('main');
      setQuery('');
      setAgeMinText(numText(initial.ageMin));
      setAgeMaxText(numText(initial.ageMax));
      setHeightMinText(numText(initial.heightMin));
      setHeightMaxText(numText(initial.heightMax));
      setCounted(null);
    }
  }

  const age = parseRangeInput(ageMinText, ageMaxText, AGE_BOUNDS);
  const height = parseRangeInput(heightMinText, heightMaxText, HEIGHT_BOUNDS);
  const rangeInvalid =
    age.minError !== null ||
    age.maxError !== null ||
    (caps.heightRange && (height.minError !== null || height.maxError !== null));

  /** The draft with the typed ranges read in. */
  const settled: TalentFilterState = useMemo(
    () => ({
      ...draft,
      ageMin: age.min ?? undefined,
      ageMax: age.max ?? undefined,
      heightMin: caps.heightRange ? (height.min ?? undefined) : undefined,
      heightMax: caps.heightRange ? (height.max ?? undefined) : undefined,
    }),
    [draft, age.min, age.max, height.min, height.max, caps.heightRange],
  );
  const draftCount = talentFilterCount(settled, caps);

  // The live count (seam): only when the screen passes countFor, which it
  // does once the server's answers carry `total`. The newest ask wins.
  const countSeq = useRef(0);
  const settledKey = JSON.stringify(settled);
  useEffect(() => {
    const seq = ++countSeq.current;
    if (!visible || !countFor || rangeInvalid) return;
    const timer = setTimeout(() => {
      countFor(JSON.parse(settledKey) as TalentFilterState)
        .then((n) => {
          if (seq === countSeq.current) setCounted({ key: settledKey, n });
        })
        .catch(() => {
          if (seq === countSeq.current) setCounted({ key: settledKey, n: null });
        });
    }, COUNT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [visible, countFor, rangeInvalid, settledKey]);

  const multi = caps.multiValue;
  const categoryOptions = offeredCategories('unknown', initial.categories);

  const rangeError = (error: RangeInputError | null, kind: 'age' | 'height'): string | undefined => {
    if (error === RANGE_INPUT_ERRORS.ORDER) return t('discover.filters.rangeOrder');
    if (error === RANGE_INPUT_ERRORS.BOUNDS) {
      const bounds = kind === 'age' ? AGE_BOUNDS : HEIGHT_BOUNDS;
      return t('discover.filters.rangeBounds', { min: bounds.min, max: bounds.max });
    }
    return undefined;
  };

  const clearAll = () => {
    setDraft(clearTalentFilters(draft));
    setAgeMinText('');
    setAgeMaxText('');
    setHeightMinText('');
    setHeightMaxText('');
  };

  const openPage = (next: Page) => {
    setQuery('');
    setPage(next);
  };

  // While a count loads (it counted another draft), or if it failed, the
  // button carries no number.
  const count = counted && counted.key === settledKey ? counted.n : null;
  const applyLabel =
    count !== null && !rangeInvalid
      ? t('discover.filters.applyWithCount', { shown: formatResultCount(count) })
      : t('discover.filters.apply');

  const footer = (
    <Stack gap={2}>
      <Button
        label={applyLabel}
        variant="primary"
        size="lg"
        fullWidth
        disabled={rangeInvalid}
        onPress={() => onApply(settled)}
      />
      <Button
        label={t('discover.filters.resetAll')}
        variant="ghost"
        size="md"
        fullWidth
        disabled={draftCount === 0}
        onPress={clearAll}
      />
    </Stack>
  );

  if (page !== 'main') {
    return (
      <FormSheet
        visible={visible}
        title={page === 'city' ? t('discover.filters.governorate') : t('discover.filters.skillsLanguages')}
        onCancel={onCancel}
        scrimLabel={t('discover.filters.closeA11y')}
        leadingAction={{ label: t('common.back'), onPress: () => setPage('main') }}
        fill
        gap={4}
        header={
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder={
              page === 'city' ? t('discover.filters.citySearch') : t('discover.filters.skillsSearch')
            }
            clearLabel={t('discover.search.clear')}
            maxLength={SEARCH_MAX_LENGTH}
            autoCorrect={false}
            returnKeyType="search"
          />
        }
        footer={footer}
      >
        {page === 'city' ? (
          <CityPage
            query={query}
            lang={lang}
            picked={draft.governorates}
            onToggle={(g) => setDraft((p) => ({ ...p, governorates: togglePick(p.governorates, g, multi) }))}
          />
        ) : (
          <SkillsPage
            query={query}
            lang={lang}
            draft={draft}
            onToggle={(kind, value) =>
              setDraft((p) => {
                if (kind === OPTION_KINDS.LANGUAGE) return { ...p, languages: togglePick(p.languages, value, true) };
                if (kind === OPTION_KINDS.DIALECT)
                  return { ...p, dialects: togglePick(p.dialects, value as Dialect, true) };
                // The server takes TALENT_SEARCH_SKILLS_MAX; past it a tick only removes.
                if (!p.skills.includes(value) && p.skills.length >= TALENT_SEARCH_SKILLS_MAX) return p;
                return { ...p, skills: togglePick(p.skills, value, true) };
              })
            }
          />
        )}
      </FormSheet>
    );
  }

  const cityValue =
    draft.governorates.length === 0
      ? t('discover.filters.anyCity')
      : joinList(
          draft.governorates.map((g) => governorateLabel(g, lang)),
          lang,
        );
  const skillsPicked = draft.skills.length + draft.languages.length + draft.dialects.length;

  return (
    <FormSheet
      visible={visible}
      title={t('discover.filters.sheetTitle')}
      onCancel={onCancel}
      scrimLabel={t('discover.filters.closeA11y')}
      footer={footer}
    >
      <ListGroup>
        <ListRow
          title={t('discover.filters.governorate')}
          value={cityValue}
          chevron
          onPress={() => openPage('city')}
        />
      </ListGroup>

      <FilterSection label={t('discover.filters.category')}>
        {categoryOptions.map((c) => (
          <Chip
            key={c}
            label={talentCategoryLabel(t, c)}
            selected={draft.categories.includes(c)}
            onPress={() => setDraft((p) => ({ ...p, categories: togglePick(p.categories, c, multi) }))}
          />
        ))}
      </FilterSection>

      <Stack gap={3}>
        <FilterLabel label={t('discover.filters.playingAge')} />
        <RangeInputs
          fromLabel={t('discover.filters.from')}
          toLabel={t('discover.filters.to')}
          minText={ageMinText}
          maxText={ageMaxText}
          onMin={setAgeMinText}
          onMax={setAgeMaxText}
          minError={rangeError(age.minError, 'age')}
          maxError={rangeError(age.maxError, 'age')}
          minPlaceholder={String(AGE_BOUNDS.min)}
          maxPlaceholder={String(AGE_BOUNDS.max)}
        />
      </Stack>

      <FilterSection label={t('discover.filters.gender')}>
        {GenderIdentityValues.map((g) => (
          <Chip
            key={g}
            label={t(`values.gender.${g}`)}
            selected={draft.gender === g}
            onPress={() => setDraft((p) => ({ ...p, gender: p.gender === g ? undefined : g }))}
          />
        ))}
      </FilterSection>

      {caps.skillsLanguages ? (
        <ListGroup>
          <ListRow
            title={t('discover.filters.skillsLanguages')}
            value={skillsPicked > 0 ? t('discover.filters.pickedCount', { picked: skillsPicked }) : undefined}
            chevron
            onPress={() => openPage('skills')}
          />
        </ListGroup>
      ) : null}

      {/* The design's "Appearance & availability", closed until opened. */}
      <Disclosure title={t('discover.filters.appearance')}>
        <Stack gap={5} style={{ paddingHorizontal: space[4], paddingTop: space[1], paddingBottom: space[4] }}>
          {caps.heightRange ? (
            <Stack gap={3}>
              <FilterLabel label={t('discover.filters.height')} />
              <RangeInputs
                fromLabel={t('discover.filters.from')}
                toLabel={t('discover.filters.to')}
                minText={heightMinText}
                maxText={heightMaxText}
                onMin={setHeightMinText}
                onMax={setHeightMaxText}
                minError={rangeError(height.minError, 'height')}
                maxError={rangeError(height.maxError, 'height')}
                minPlaceholder="150"
                maxPlaceholder="190"
              />
            </Stack>
          ) : null}

          <FilterSection label={t('discover.filters.build')}>
            {BodyBuildValues.map((b) => (
              <Chip
                key={b}
                label={t(`values.build.${b}`)}
                selected={draft.builds.includes(b)}
                onPress={() => setDraft((p) => ({ ...p, builds: togglePick(p.builds, b, multi) }))}
              />
            ))}
          </FilterSection>

          <FilterSection label={t('discover.filters.hairColor')}>
            {HairColorValues.map((h) => (
              <Chip
                key={h}
                label={t(`values.hairColor.${h}`)}
                selected={draft.hairColors.includes(h)}
                onPress={() => setDraft((p) => ({ ...p, hairColors: togglePick(p.hairColors, h, multi) }))}
              />
            ))}
          </FilterSection>
        </Stack>

        {caps.freeFrom ? (
          <ListRow
            kind="fact"
            title={t('discover.filters.freeFrom')}
            subtitle={t('discover.filters.freeFromHint')}
            trailing={
              <ToggleSwitch
                value={draft.freeFrom !== undefined}
                onValueChange={(on) =>
                  setDraft((p) => ({ ...p, freeFrom: on ? todayCalendarDay() : undefined }))
                }
                accessibilityLabel={t('discover.filters.freeFrom')}
              />
            }
          />
        ) : null}
        {caps.freeFrom && draft.freeFrom !== undefined ? (
          <View style={{ paddingHorizontal: space[4], paddingBottom: space[3] }}>
            <DateField
              label={t('discover.filters.firstShootDay')}
              value={`${draft.freeFrom}T00:00:00.000Z`}
              minDate={new Date()}
              onChange={(iso) => setDraft((p) => ({ ...p, freeFrom: iso.slice(0, 10) }))}
            />
          </View>
        ) : null}
        {caps.hasReel ? (
          <ListRow
            kind="fact"
            title={t('discover.filters.hasReel')}
            trailing={
              <ToggleSwitch
                value={draft.hasReel === true}
                onValueChange={(on) => setDraft((p) => ({ ...p, hasReel: on ? true : undefined }))}
                accessibilityLabel={t('discover.filters.hasReel')}
              />
            }
          />
        ) : null}
      </Disclosure>

      {caps.sort ? (
        <Stack gap={3}>
          <FilterLabel label={t('discover.filters.sort')} />
          <Segment<TalentSearchSort>
            value={draft.sort ?? 'BEST_FIT'}
            onChange={(sort) => setDraft((p) => ({ ...p, sort }))}
            fullWidth
            options={TalentSearchSortValues.map((value) => ({
              value,
              label: t(`discover.sort.${value}`),
            }))}
          />
        </Stack>
      ) : null}
    </FormSheet>
  );
}

// =============================================================================
// Inner pages
// =============================================================================

function CityPage({
  query,
  lang,
  picked,
  onToggle,
}: {
  query: string;
  lang: 'en' | 'ar';
  picked: readonly EgyptGovernorate[];
  onToggle: (g: EgyptGovernorate) => void;
}) {
  const { t } = useTranslation();
  // A city typed finds its governorate (Sheikh Zayed finds Giza): the
  // search filters by governorate.
  const governorates = useMemo(() => {
    if (!query.trim()) {
      return [...EgyptGovernorates].sort((a, b) =>
        governorateLabel(a, lang).localeCompare(governorateLabel(b, lang), lang),
      );
    }
    const seen = new Set<EgyptGovernorate>();
    for (const hit of searchLocations(query, { lang, mode: LOCATION_PICK_MODES.GOVERNORATE })) {
      seen.add(hit.governorate);
    }
    return [...seen];
  }, [query, lang]);

  if (governorates.length === 0) {
    return (
      <Text tone="secondary" align="center">
        {t('discover.filters.noMatch')}
      </Text>
    );
  }
  return (
    <ListGroup>
      {governorates.map((g) => (
        <TickRow key={g} label={governorateLabel(g, lang)} checked={picked.includes(g)} onToggle={() => onToggle(g)} />
      ))}
    </ListGroup>
  );
}

function SkillsPage({
  query,
  lang,
  draft,
  onToggle,
}: {
  query: string;
  lang: 'en' | 'ar';
  draft: TalentFilterState;
  onToggle: (kind: OptionKind, value: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { taxonomy } = useSkillTaxonomy({ refreshIfStale: true });
  const skillGroups = useMemo(() => pickableGroups(taxonomy, SKILL_AUDIENCES.ADULT), [taxonomy]);
  const languageGroups = useMemo(() => {
    const en = i18n.getFixedT('en');
    const ar = i18n.getFixedT('ar');
    return languageDialectGroups((d, l) => (l === 'en' ? en : ar)(`wizard.skills.dialects.${d}`), {
      languages: { en: en('discover.filters.languages'), ar: ar('discover.filters.languages') },
      dialects: { en: en('discover.filters.dialects'), ar: ar('discover.filters.dialects') },
    });
  }, [i18n]);

  const isPicked = (kind: OptionKind, value: string) =>
    kind === OPTION_KINDS.LANGUAGE
      ? draft.languages.includes(value)
      : kind === OPTION_KINDS.DIALECT
        ? draft.dialects.includes(value as Dialect)
        : draft.skills.includes(value);

  if (query.trim()) {
    const hits = searchSkillsAndLanguages(query, skillGroups, languageGroups);
    if (hits.length === 0) {
      return (
        <Text tone="secondary" align="center">
          {t('discover.filters.noMatch')}
        </Text>
      );
    }
    return (
      <ListGroup>
        {hits.map((hit) => (
          <TickRow
            key={`${hit.kind}:${hit.value}`}
            label={hit.label[lang]}
            checked={isPicked(hit.kind, hit.value)}
            onToggle={() => onToggle(hit.kind, hit.value)}
          />
        ))}
      </ListGroup>
    );
  }

  const [languages, dialects] = languageGroups;
  const pickedIn = (values: readonly string[], kind: OptionKind) =>
    values.filter((value) => isPicked(kind, value)).length;
  const titled = (name: string, picked: number) =>
    picked > 0 ? t('discover.filters.groupPicked', { group: name, picked }) : name;

  return (
    <>
      <Text variant="footnote" tone="secondary">
        {t('discover.filters.skillsAllHint')}
      </Text>
      <Disclosure
        title={titled(languages.name[lang], pickedIn(languages.sections[0].skills.map((s) => s.value), OPTION_KINDS.LANGUAGE))}
        initiallyOpen
      >
        {languages.sections[0].skills.map((item) => (
          <TickRow
            key={item.value}
            label={item.label[lang]}
            checked={isPicked(OPTION_KINDS.LANGUAGE, item.value)}
            onToggle={() => onToggle(OPTION_KINDS.LANGUAGE, item.value)}
          />
        ))}
      </Disclosure>
      <Disclosure title={titled(dialects.name[lang], pickedIn(DIALECT_PICKER_ORDER, OPTION_KINDS.DIALECT))}>
        {dialects.sections[0].skills.map((item) => (
          <TickRow
            key={item.value}
            label={item.label[lang]}
            checked={isPicked(OPTION_KINDS.DIALECT, item.value)}
            onToggle={() => onToggle(OPTION_KINDS.DIALECT, item.value)}
          />
        ))}
      </Disclosure>
      {skillGroups.map((group) => {
        const values = group.sections.flatMap((section) => section.skills.map((s) => s.value));
        return (
          <Disclosure key={group.id} title={titled(group.name[lang], pickedIn(values, OPTION_KINDS.SKILL))}>
            {group.sections.flatMap((section) =>
              section.skills.map((skill) => (
                <TickRow
                  key={skill.value}
                  label={skill.label[lang]}
                  checked={draft.skills.includes(skill.value)}
                  onToggle={() => onToggle(OPTION_KINDS.SKILL, skill.value)}
                />
              )),
            )}
          </Disclosure>
        );
      })}
    </>
  );
}

// =============================================================================
// Parts
// =============================================================================

/** A tick row inside a list card: the shared TickBox, inset like a row. */
function TickRow({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <View style={{ paddingHorizontal: space[4], paddingVertical: space[1] }}>
      <TickBox label={label} checked={checked} onToggle={onToggle} />
    </View>
  );
}

function RangeInputs({
  fromLabel,
  toLabel,
  minText,
  maxText,
  onMin,
  onMax,
  minError,
  maxError,
  minPlaceholder,
  maxPlaceholder,
}: {
  fromLabel: string;
  toLabel: string;
  minText: string;
  maxText: string;
  onMin: (v: string) => void;
  onMax: (v: string) => void;
  minError?: string;
  maxError?: string;
  minPlaceholder: string;
  maxPlaceholder: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'flex-start' }}>
      <View style={{ flex: 1 }}>
        <Input
          label={fromLabel}
          value={minText}
          onChangeText={(v) => onMin(numericInput(v))}
          keyboardType={NUMBER_KEYBOARD}
          placeholder={minPlaceholder}
          error={minError}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Input
          label={toLabel}
          value={maxText}
          onChangeText={(v) => onMax(numericInput(v))}
          keyboardType={NUMBER_KEYBOARD}
          placeholder={maxPlaceholder}
          error={maxError}
        />
      </View>
    </View>
  );
}

function FilterLabel({ label }: { label: string }) {
  return (
    <Text variant="headline" accessibilityRole="header">
      {label}
    </Text>
  );
}

function FilterSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Stack gap={3}>
      <FilterLabel label={label} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2], rowGap: space[3] }}>
        {children}
      </View>
    </Stack>
  );
}
