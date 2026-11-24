import { Image } from 'expo-image';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';

import { Button, Tag, Text } from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import {
  compareColumnWidth,
  type CompareColumn,
  type CompareRequirements,
} from '@/src/lib/applicant-compare';
import { isolate, numberRange } from '@/src/lib/bidi';
import { joinList } from '@/src/lib/date-format';
import { sortDialects } from '@/src/lib/dialect-sections';
import { governorateLabel } from '@/src/lib/location-labels';
import {
  LOOK_MEASURES,
  formatLookRange,
  isOutsideRange,
  rangeFit,
  type RangeFit,
} from '@/src/lib/role-look';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';
import { languageLabel } from '@/src/shared/taxonomy/languages';

// =============================================================================
// CompareTable (R-13) — a row-labelled table: a leading label column that
// stays put, one column per applicant that scrolls sideways when 3 or 4 do
// not fit a phone. The label column names each requirement and, under it,
// what the role asks for; each cell is that applicant's value.
//
// The label column sits beside the horizontal scroller in a plain flex row
// (no absolute offsets, so it is on the leading edge in RTL too) and never
// scrolls away. Rows are measured (one onLayout per row, not per cell) and
// the label cells take the same heights, so labels line up with their row
// at any Dynamic Type size.
// =============================================================================

/** Leading label column (pilot: 92). */
const LABEL_WIDTH = 96;
/** Narrowest applicant column before the table scrolls (pilot: 132). */
const MIN_COLUMN_WIDTH = 128;
/** Headshot, width : height (4:5 portrait, as on the applicant screen). */
const HEADSHOT_RATIO = 4 / 5;
const EMPTY_VALUE = '—';
const HEAD_ROW = 'head';

interface Props {
  readonly lang: 'en' | 'ar';
  readonly requirements: CompareRequirements;
  readonly columns: readonly CompareColumn[];
  readonly busyId: string | null;
  readonly onShortlist: (column: CompareColumn) => void;
  readonly onReject: (column: CompareColumn) => void;
  readonly onOpen: (column: CompareColumn) => void;
}

interface FactRow {
  readonly key: string;
  readonly label: string;
  /** What the role asks for, under the label. */
  readonly requirement: string | null;
  readonly value: (column: CompareColumn) => string;
  /**
   * Where the value sits against the requirement (age, height, weight):
   * drawn as a second line. Null when the role asks for no range.
   */
  readonly fit?: (column: CompareColumn) => RangeFit | null;
}

export function CompareTable({
  lang,
  requirements,
  columns,
  busyId,
  onShortlist,
  onReject,
  onOpen,
}: Props) {
  const theme = useTheme(lang);
  const { width } = useWindowDimensions();
  const rows = useFactRows(lang, requirements);
  // Natural heights: of each scrolling row, and of each label's content.
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});
  const [labelHeights, setLabelHeights] = useState<Record<string, number>>({});

  const measure = useCallback(
    (setter: typeof setRowHeights, key: string) => (e: LayoutChangeEvent) => {
      const h = Math.ceil(e.nativeEvent.layout.height);
      setter((prev) => (prev[key] === h ? prev : { ...prev, [key]: h }));
    },
    [],
  );

  const available = width - space[4] * 2 - LABEL_WIDTH;
  const columnWidth = compareColumnWidth(available, columns.length, MIN_COLUMN_WIDTH);
  const scrolls = columnWidth * columns.length > available;
  const hairline = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border };

  const rowKeys = [HEAD_ROW, ...rows.map((r) => r.key)];

  return (
    // Plain flex, no absolute positioning: a row lays out from the reading
    // edge in both directions (native RTL and web `dir="rtl"`), so the label
    // column is at the start (right in Arabic) and the applicant columns
    // flow toward the end. Header and body rows are children of ONE
    // horizontal scroller, so they always share its scroll position.
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: LABEL_WIDTH }}>
        {rowKeys.map((key) => {
          const row = rows.find((r) => r.key === key);
          return (
            <View
              key={key}
              style={[{ height: rowHeights[key] }, key === HEAD_ROW ? null : hairline]}
            >
              <View
                onLayout={measure(setLabelHeights, key)}
                style={{ paddingVertical: space[3], paddingEnd: space[2], gap: 2 }}
              >
                {row ? (
                  <>
                    <Text variant="footnote" tone="secondary">
                      {row.label}
                    </Text>
                    {row.requirement ? (
                      <Text variant="footnote" tabular>
                        {row.requirement}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      <ScrollView
        horizontal
        scrollEnabled={scrolls}
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexDirection: 'column' }}
      >
        <TableRow onLayout={measure(setRowHeights, HEAD_ROW)} minHeight={labelHeights[HEAD_ROW]}>
          {columns.map((column) => (
            <View key={column.applicationId} style={{ width: columnWidth }}>
              <HeadCell
                column={column}
                width={columnWidth}
                busy={busyId === column.applicationId}
                disabled={busyId !== null}
                onShortlist={() => onShortlist(column)}
                onReject={() => onReject(column)}
                onOpen={() => onOpen(column)}
              />
            </View>
          ))}
        </TableRow>
        {rows.map((row) => (
          <TableRow
            key={row.key}
            style={hairline}
            onLayout={measure(setRowHeights, row.key)}
            minHeight={labelHeights[row.key]}
          >
            {columns.map((column) => (
              <View
                key={column.applicationId}
                style={{
                  width: columnWidth,
                  paddingHorizontal: space[2],
                  paddingVertical: space[3],
                  gap: 2,
                }}
              >
                <Text variant="subhead" tabular>
                  {row.value(column)}
                </Text>
                {row.fit ? <FitMark fit={row.fit(column)} /> : null}
              </View>
            ))}
          </TableRow>
        ))}
      </ScrollView>
    </View>
  );
}

const FIT_COPY_KEYS = {
  in: 'applications.producer.compare.fitIn',
  below: 'applications.producer.compare.fitOut',
  above: 'applications.producer.compare.fitOut',
  missing: 'applications.producer.compare.fitMissing',
} as const satisfies Record<RangeFit, string>;

/**
 * In range / outside range / not given, under a value the role set a range
 * for. Words, not a colour alarm (casting against the brief is the
 * producer's call): outside reads in ink and semibold, in range in
 * secondary, not given in tertiary — never scored as a miss.
 */
function FitMark({ fit }: { fit: RangeFit | null }) {
  const { t } = useTranslation();
  if (fit === null) return null;
  const outside = isOutsideRange(fit);
  return (
    <Text
      variant="footnote"
      tone={outside ? 'primary' : fit === 'missing' ? 'tertiary' : 'secondary'}
      weight={outside ? '600' : undefined}
    >
      {t(FIT_COPY_KEYS[fit])}
    </Text>
  );
}

/** One table row inside the scroller; its measured height sizes the label beside it. */
function TableRow({
  children,
  style,
  minHeight,
  onLayout,
}: {
  children: ReactNode;
  style?: object;
  minHeight?: number;
  onLayout: (e: LayoutChangeEvent) => void;
}) {
  return (
    <View onLayout={onLayout} style={[{ flexDirection: 'row', minHeight }, style]}>
      {children}
    </View>
  );
}

function HeadCell({
  column,
  width,
  busy,
  disabled,
  onShortlist,
  onReject,
  onOpen,
}: {
  column: CompareColumn;
  width: number;
  busy: boolean;
  disabled: boolean;
  onShortlist: () => void;
  onReject: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const mediaWidth = width - space[2] * 2;
  const statusLabel =
    column.status === 'REJECTED'
      ? t('applications.folderNo')
      : t(`applications.status.${column.status}`, { defaultValue: column.status });

  return (
    <View style={{ paddingHorizontal: space[2], paddingBottom: space[3], gap: space[2] }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t('applications.producer.compare.openA11y', {
          name: isolate(column.name),
        })}
        style={({ pressed }) => ({ gap: space[2], opacity: pressed ? 0.85 : 1 })}
      >
        {column.photoUrl ? (
          <Image
            source={{ uri: column.photoUrl }}
            accessibilityLabel={t('applications.producer.headshotA11y', {
              name: isolate(column.name),
            })}
            contentFit="cover"
            style={{
              width: mediaWidth,
              height: mediaWidth / HEADSHOT_RATIO,
              borderRadius: radius.md,
              backgroundColor: theme.chip,
            }}
          />
        ) : (
          <View
            style={{
              width: mediaWidth,
              height: mediaWidth / HEADSHOT_RATIO,
              borderRadius: radius.md,
              backgroundColor: theme.chip,
            }}
          />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="headline" numberOfLines={2} style={{ flexShrink: 1 }}>
            {column.name}
          </Text>
          {column.verified ? <VerifiedCheck size={15} /> : null}
        </View>
      </Pressable>
      <Tag label={statusLabel} tone={applicationStatusTone(column.status)} alignSelf="flex-start" />
      {busy ? (
        <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : (
        <View style={{ gap: space[1] }}>
          {column.canShortlist ? (
            <Button
              label={t('applications.shortlistCta')}
              variant="secondary"
              size="sm"
              fullWidth
              disabled={disabled}
              onPress={onShortlist}
            />
          ) : null}
          {column.canReject ? (
            <Pressable
              onPress={onReject}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              accessibilityLabel={`${t('applications.rejectCta')}, ${column.name}`}
              style={({ pressed }) => ({
                minHeight: MIN_TOUCH_TARGET,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: radius.button,
                backgroundColor: pressed ? theme.pressedFill : 'transparent',
              })}
            >
              <Text variant="label" tone={disabled ? 'tertiary' : 'danger'} compact numberOfLines={1}>
                {t('applications.rejectCta')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** The requirement rows, localised. A role with no must-have skills drops that row. */
function useFactRows(lang: 'en' | 'ar', req: CompareRequirements): FactRow[] {
  const { t } = useTranslation();
  const dialectName = (d: string) => t(`wizard.skills.dialects.${d}`, { defaultValue: d });
  const ageRequirement =
    req.ageMin !== null && req.ageMax !== null
      ? numberRange(req.ageMin, req.ageMax)
      : req.ageMin !== null
        ? t('applications.producer.compare.ageFrom', { min: req.ageMin })
        : req.ageMax !== null
          ? t('applications.producer.compare.ageUpTo', { max: req.ageMax })
          : null;
  const hits = (h: { hits: number; total: number }) =>
    t('applications.producer.compare.hits', { hits: h.hits, total: h.total });

  const rows: (FactRow | null)[] = [
    {
      key: 'age',
      label: t('applications.producer.compare.age'),
      requirement: ageRequirement,
      value: (c) => (c.age === null ? EMPTY_VALUE : `${c.age}`),
      // The same in / outside / not given marking as height and weight.
      fit: (c) => rangeFit(c.age, req.ageMin, req.ageMax),
    },
    {
      key: 'height',
      label: t('applications.producer.compare.height'),
      requirement: formatLookRange(LOOK_MEASURES.HEIGHT, req.heightMinCm, req.heightMaxCm, t),
      value: (c) =>
        c.heightCm === null
          ? EMPTY_VALUE
          : t('applications.producer.compare.heightValue', { value: c.heightCm }),
      fit: (c) => c.heightFit,
    },
    {
      key: 'weight',
      label: t('applications.producer.compare.weight'),
      requirement: formatLookRange(LOOK_MEASURES.WEIGHT, req.weightMinKg, req.weightMaxKg, t),
      value: (c) =>
        c.weightKg === null
          ? EMPTY_VALUE
          : t('applications.producer.compare.weightValue', { value: c.weightKg }),
      fit: (c) => c.weightFit,
    },
    {
      key: 'location',
      label: t('applications.producer.compare.location'),
      requirement: req.governorate ? isolate(governorateLabel(req.governorate, lang)) : null,
      value: (c) => (c.governorate ? isolate(governorateLabel(c.governorate, lang)) : EMPTY_VALUE),
    },
    {
      key: 'dialects',
      label: t('applications.producer.compare.dialects'),
      requirement:
        req.dialects.length > 0 ? joinList(sortDialects(req.dialects).map(dialectName), lang) : null,
      value: (c) =>
        c.dialectHits
          ? hits(c.dialectHits)
          : c.dialects.length > 0
            ? joinList(sortDialects(c.dialects).map(dialectName), lang)
            : EMPTY_VALUE,
    },
    {
      key: 'languages',
      label: t('applications.producer.compare.languages'),
      requirement: null,
      value: (c) =>
        c.languages.length > 0
          ? joinList(
              c.languages.map((l) => languageLabel(l, lang)),
              lang,
            )
          : EMPTY_VALUE,
    },
    req.requiredSkillCount > 0
      ? {
          key: 'skills',
          label: t('applications.producer.compare.skills'),
          requirement: null,
          value: (c) => (c.requiredSkills ? hits(c.requiredSkills) : EMPTY_VALUE),
        }
      : null,
    {
      key: 'tape',
      label: t('applications.producer.compare.tape'),
      requirement: null,
      value: (c) =>
        c.tape === 'received'
          ? t('applications.producer.compare.tapeReceived')
          : c.tape === 'requested'
            ? t('applications.producer.compare.tapeRequested')
            : t('applications.producer.compare.tapeNone'),
    },
  ];
  return rows.filter((r): r is FactRow => r !== null);
}
