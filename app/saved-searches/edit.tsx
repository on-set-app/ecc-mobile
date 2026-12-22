import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, View } from 'react-native';

import {
  Button,
  Input,
  KeyboardAvoider,
  KeyboardScrollView,
  ListGroup,
  ListRow,
  OptionRow,
  SheetHeader,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  withScreenConfirmSheet,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isolate } from '@/src/lib/bidi';
import type { PushPermission } from '@/src/lib/notification-primer';
import { getPushPermission } from '@/src/lib/push-registration';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { decodeFiltersParam, summarizeFilters } from '@/src/lib/saved-search';
import {
  createSavedSearch,
  deleteSavedSearch,
  listSavedSearches,
  updateSavedSearch,
} from '@/src/lib/saved-search-client';
import {
  SAVED_SEARCH_NAME_MAX,
  SavedSearchFrequencies,
  type SavedSearchFilters,
  type SavedSearchFrequency,
  type SavedSearchView,
} from '@/src/shared/dto/saved-search';
import { getProjectTypes } from '@/src/store/project-types';

// =============================================================================
// T-05 Save this search (sheet) — new (`?filters=`) or edit (`?id=`).
// -----------------------------------------------------------------------------
// Modal grammar: Cancel leading, Save trailing (off while the name is empty or
// a request is in flight). The name starts as a summary of the filters
// ("Actor · Cairo · Paid"); the alert choice defaults to Daily (T-05 AC).
// When push is not on, one neutral line says alerts need it and "Turn on"
// opens the primer (or Settings once the OS will not ask again).
//
// Edit mode ends with "Delete search", which asks first (C-09) and then
// dismisses. Saving a new search toasts "Search saved" with "Open", which
// lands on Saved › Searches, where it sits at the top.
// =============================================================================

const FALLBACK_HREF = '/saved?seg=searches';
const SAVED_SEARCHES_HREF = '/saved?seg=searches';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; existing: SavedSearchView | null; filters: SavedSearchFilters };

function SaveSearchSheet() {
  const { id, filters: filtersParam } = useLocalSearchParams<{ id?: string; filters?: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const editing = typeof id === 'string' && id.length > 0;

  const newFilters = useMemo(() => decodeFiltersParam(filtersParam) ?? {}, [filtersParam]);
  const [load, setLoad] = useState<Load>(() =>
    editing ? { status: 'loading' } : { status: 'ready', existing: null, filters: newFilters },
  );
  const [name, setName] = useState(() =>
    editing ? '' : summarizeFilters(newFilters, t, lang, getProjectTypes()),
  );
  const [frequency, setFrequency] = useState<SavedSearchFrequency>(SavedSearchFrequencies.Daily);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<PushPermission | null>(null);

  // Edit mode: the list is small and already the source of truth; there is
  // no single-search read.
  useEffect(() => {
    if (!editing) return;
    let active = true;
    listSavedSearches()
      .then((result) => {
        if (!active) return;
        const found = result.items.find((s) => s.id === id) ?? null;
        if (!found) {
          setLoad({ status: 'error', message: t('savedSearches.errors.missing') });
          return;
        }
        setName(found.name);
        setFrequency(found.frequency);
        setLoad({ status: 'ready', existing: found, filters: found.filters });
      })
      .catch((err: unknown) => {
        if (active) {
          setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'savedSearches.errors.load' }) });
        }
      });
    return () => {
      active = false;
    };
  }, [editing, id, t]);

  useEffect(() => {
    let active = true;
    void getPushPermission().then((p) => {
      if (active) setPermission(p);
    });
    return () => {
      active = false;
    };
  }, []);

  const close = () => safeBack(router, FALLBACK_HREF as never);
  const trimmed = name.trim();
  const canSave = load.status === 'ready' && trimmed.length > 0 && !busy;

  const save = async () => {
    if (load.status !== 'ready' || !canSave) return;
    setBusy(true);
    try {
      if (load.existing) {
        await updateSavedSearch(load.existing.id, { name: trimmed, frequency });
        close();
        toast.showSuccess(t('savedSearches.sheet.updated'));
      } else {
        await createSavedSearch({ name: trimmed, filters: load.filters, frequency });
        close();
        toast.showSuccess(t('savedSearches.sheet.saved'), {
          action: {
            label: t('savedSearches.sheet.open'),
            onPress: () => router.push(SAVED_SEARCHES_HREF as never),
          },
        });
      }
    } catch (err) {
      setBusy(false);
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'savedSearches.errors.save' }));
    }
  };

  const remove = async (search: SavedSearchView) => {
    setBusy(true);
    try {
      await deleteSavedSearch(search.id);
      close();
      toast.showSuccess(t('savedSearches.deleted'));
    } catch (err) {
      setBusy(false);
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'savedSearches.errors.delete' }));
    }
  };

  const confirmDelete = (search: SavedSearchView) => {
    if (busy) return;
    confirmSheet.show({
      title: t('savedSearches.sheet.deleteTitle'),
      message: t('savedSearches.sheet.deleteBody', { name: isolate(search.name) }),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('savedSearches.sheet.deleteCta'),
          variant: 'destructive',
          onPress: () => void remove(search),
        },
      ],
    });
  };

  const turnOnPush = () => {
    if (permission?.status === 'undetermined' && permission.canAskAgain) {
      router.push('/notification-primer' as never);
    } else {
      void Linking.openSettings();
    }
  };

  // Only when the OS can tell us, and only when alerts would push at all.
  const showPushNotice =
    permission !== null && permission.status !== 'granted' && frequency !== SavedSearchFrequencies.Off;

  const options: { value: SavedSearchFrequency; title: string; subtitle?: string }[] = [
    {
      value: SavedSearchFrequencies.Instant,
      title: t('savedSearches.frequency.instant'),
      subtitle: t('savedSearches.frequency.instantHint'),
    },
    {
      value: SavedSearchFrequencies.Daily,
      title: t('savedSearches.frequency.daily'),
      subtitle: t('savedSearches.frequency.dailyHint'),
    },
    { value: SavedSearchFrequencies.Off, title: t('savedSearches.frequency.off') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SheetHeader
        title={editing ? t('savedSearches.sheet.titleEdit') : t('savedSearches.sheet.titleNew')}
        leftAction={{ label: t('common.cancel'), onPress: close }}
        rightAction={{
          label: t('savedSearches.sheet.save'),
          emphasized: true,
          disabled: !canSave,
          onPress: () => void save(),
        }}
      />
      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : load.status === 'error' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Text variant="callout" tone="secondary" align="center">
            {load.message}
          </Text>
        </View>
      ) : (
        <KeyboardAvoider>
          <KeyboardScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[4],
              paddingBottom: space[12],
              gap: space[6],
            }}
          >
            <WithPageIllustration kind="viewfinder">
              <Input
                label={t('savedSearches.sheet.name')}
                value={name}
                onChangeText={setName}
                maxLength={SAVED_SEARCH_NAME_MAX}
                autoCorrect={false}
                returnKeyType="done"
                editable={!busy}
              />
            </WithPageIllustration>

            <Stack gap={2}>
              <Text variant="headline" accessibilityRole="header">
                {t('savedSearches.sheet.alerts')}
              </Text>
              <View accessibilityRole="radiogroup" style={{ gap: space[2] }}>
                {options.map((option) => (
                  <OptionRow
                    key={option.value}
                    title={option.title}
                    subtitle={option.subtitle}
                    selected={frequency === option.value}
                    onPress={() => setFrequency(option.value)}
                  />
                ))}
              </View>
            </Stack>

            {showPushNotice ? (
              <Surface padding={4}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                  <Text variant="callout" tone="secondary" style={{ flex: 1 }}>
                    {t('savedSearches.sheet.pushNotice')}
                  </Text>
                  <Button label={t('savedSearches.sheet.pushTurnOn')} variant="tinted" size="sm" onPress={turnOnPush} />
                </View>
              </Surface>
            ) : null}

            {load.existing ? (
              <ListGroup>
                <ListRow
                  title={t('savedSearches.sheet.deleteCta')}
                  tone="danger"
                  chevron={false}
                  disabled={busy}
                  onPress={() => load.existing && confirmDelete(load.existing)}
                />
              </ListGroup>
            ) : null}
          </KeyboardScrollView>
        </KeyboardAvoider>
      )}
    </View>
  );
}

// Its confirm sheet is hosted inside the modal (see withScreenConfirmSheet).
export default withTalentRoute(withScreenConfirmSheet(SaveSearchSheet));
