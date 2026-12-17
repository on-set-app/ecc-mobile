import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  View,
} from 'react-native';

import {
  Button,
  Input,
  ListGroup,
  ListRow,
  Segment,
  SheetHeader,
  Stack,
  Text,
  useConfirmSheet,
  withScreenConfirmSheet,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { listProjectApplications } from '@/src/lib/application-client';
import { createClientLink } from '@/src/lib/client-link-client';
import {
  canCreateLink,
  canMoveChecked,
  clientLinkErrorMessage,
  createdToastMessage,
  defaultLinkName,
  defaultPeople,
  moveChecked,
  positionOf,
  rolesForLinks,
  selectedIds,
  shareMessage,
  shouldRefetchPeople,
  togglePerson,
  type PickPerson,
} from '@/src/lib/client-links';
import { getProject, getProjectStats } from '@/src/lib/project-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { LockGlyph } from '@/src/screens/applicant-notes/NoteGlyphs';
import { PersonPickRow, SwitchRow } from '@/src/screens/client-links/PersonPickRow';
import type { ApplicationListResult } from '@/src/shared/dto/application';
import {
  CLIENT_LINK_DEFAULT_EXPIRY_DAYS,
  CLIENT_LINK_EXPIRY_DAYS,
  CLIENT_LINK_MAX_ENTRIES,
  CLIENT_LINK_NAME_MAX,
  type ClientLinkExpiryDays,
} from '@/src/shared/dto/client-link';
import type { RoleView } from '@/src/shared/dto/project';

// =============================================================================
// R-18-new Create client link (producer) — a modal sheet over R-18.
// -----------------------------------------------------------------------------
// `?id=<projectId>[&roleId=]`. Cancel leading, Create trailing (off until a
// role, a name and at least one person are set, and while saving).
//   Name    — prefilled "{role} shortlist" until the producer types their own.
//   Role    — the project's roles with someone shortlisted (a menu when > 1).
//   People  — the shortlist pre-checked in shortlist order, then everyone to
//             review unchecked; Move up / Move down (visible buttons and row
//             accessibility actions) set the order the client sees.
//   Include — Photos on, Tapes on, My private notes off, Ask for a PIN off.
//   Expires — 1 / 3 / 7 / 14 days, 7 by default.
// Create copies the URL, opens the system share sheet (while the sheet is
// still up, so iOS has something to present from), then dismisses and says
// "Link created and copied" — or, with a PIN, names the PIN to send
// separately (it never goes in the shared message). While Create is in
// flight the sheet cannot be dismissed (Cancel off, swipe blocked through
// usePreventRemove, which the native stack turns into preventNativeDismiss).
// R-18 refetches on focus.
// =============================================================================

/** One page of each folder; a link shows at most 30 people anyway. */
const PEOPLE_PAGE_LIMIT = 50;
const EMPTY_PAGE: ApplicationListResult = { items: [], nextCursor: null };

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; roles: RoleView[] };

/** The people of one role. A different role than the one picked means it is still loading. */
type PeopleState =
  | { roleId: string; status: 'error'; message: string }
  | { roleId: string; status: 'ready'; people: PickPerson[] };

function NewClientLinkSheet() {
  const { id: projectId, roleId: roleParam } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [roleId, setRoleId] = useState<string | null>(null);
  const [peopleState, setPeopleState] = useState<PeopleState | null>(null);
  // Null until the producer types: the name then follows the picked role.
  const [customName, setCustomName] = useState<string | null>(null);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeTapes, setIncludeTapes] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [requirePin, setRequirePin] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState<ClientLinkExpiryDays>(CLIENT_LINK_DEFAULT_EXPIRY_DAYS);
  const [busy, setBusy] = useState(false);
  // Bumped by Retry / after a stale-people refusal to run the loads again.
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [peopleAttempt, setPeopleAttempt] = useState(0);
  // The newest people request; an older one finishing late is ignored.
  const peopleRequestRef = useRef(0);
  // The loads read copy through this, so a language change does not refetch.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const allowDismiss = usePreventRemove(busy);

  const close = useCallback(() => {
    safeBack(router, (projectId ? `/projects/${projectId}/client-links` : '/(tabs)/projects') as never);
  }, [projectId, router]);

  const roles = load.status === 'ready' ? load.roles : [];
  const role = roles.find((r) => r.id === roleId) ?? null;
  const name = customName ?? (role ? defaultLinkName(role.title, t) : '');
  const peopleReady =
    peopleState && peopleState.roleId === roleId && peopleState.status === 'ready' ? peopleState : null;
  const people = peopleReady?.people ?? [];
  const setPeople = (update: (prev: PickPerson[]) => PickPerson[]) =>
    setPeopleState((prev) =>
      prev && prev.status === 'ready' ? { ...prev, people: update(prev.people) } : prev,
    );

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    Promise.all([getProject(projectId), getProjectStats(projectId).catch(() => null)])
      .then(([project, stats]) => {
        if (!active) return;
        const eligible = rolesForLinks(project.roles, stats);
        setLoad({ status: 'ready', roles: eligible });
        const initial = eligible.find((r) => r.id === roleParam) ?? eligible[0] ?? null;
        setRoleId(initial?.id ?? null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, tRef.current, {
            fallbackKey: 'clientLinks.errors.load',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        });
      });
    return () => {
      active = false;
    };
  }, [loadAttempt, projectId, roleParam]);

  useEffect(() => {
    if (!projectId || !roleId) return;
    const request = ++peopleRequestRef.current;
    const page = (folder: 'shortlist' | 'to_review') =>
      listProjectApplications(projectId, { folder, roleId, sort: 'TRUST', limit: PEOPLE_PAGE_LIMIT });
    Promise.all([page('shortlist'), page('to_review').catch(() => EMPTY_PAGE)])
      .then(([shortlist, others]) => {
        if (request !== peopleRequestRef.current) return;
        setPeopleState({ roleId, status: 'ready', people: defaultPeople(shortlist.items, others.items) });
      })
      .catch((err: unknown) => {
        if (request !== peopleRequestRef.current) return;
        setPeopleState({
          roleId,
          status: 'error',
          message: apiErrorCopy(err, tRef.current, {
            fallbackKey: 'clientLinks.errors.loadPeople',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        });
      });
  }, [peopleAttempt, projectId, roleId]);

  const retryLoad = () => {
    setLoad({ status: 'loading' });
    setLoadAttempt((n) => n + 1);
  };

  const refetchPeople = () => {
    setPeopleState(null);
    setPeopleAttempt((n) => n + 1);
  };

  const pickRole = () => {
    confirmSheet.show({
      presentation: 'menu',
      title: t('clientLinks.new.pickRole'),
      cancelLabel: t('common.cancel'),
      actions: roles.map((r) => ({
        label: r.title,
        variant: 'secondary' as const,
        onPress: () => setRoleId(r.id),
      })),
    });
  };

  const onToggle = (applicationId: string) => {
    const result = togglePerson(people, applicationId);
    if (result.refused) {
      toast.showError(t('clientLinks.new.entryLimit', { count: CLIENT_LINK_MAX_ENTRIES }));
      return;
    }
    setPeople(() => result.people);
  };

  // Only the checked people have an order; the move jumps over unchecked rows.
  const onMove = (index: number, direction: -1 | 1) => {
    const person = people[index];
    const result = moveChecked(people, index, direction);
    if (!person || result.position === null) return;
    setPeople(() => result.people);
    AccessibilityInfo.announceForAccessibility(
      t('clientLinks.new.movedTo', { name: person.name, position: result.position }),
    );
  };

  const ready = canCreateLink({ name, roleId, people, busy }) && peopleReady !== null;

  const onCreate = async () => {
    if (!projectId || !roleId || !ready) return;
    setBusy(true);
    try {
      const created = await createClientLink(projectId, {
        name: name.trim(),
        roleId,
        applicationIds: selectedIds(people),
        includePhotos,
        includeTapes,
        includeNotes,
        requirePin,
        expiresInDays,
      });
      await Clipboard.setStringAsync(created.url).catch(() => undefined);
      // Cancelling the share sheet is fine: the link is made and copied.
      await Share.share({ message: shareMessage(created, t) }).catch(() => undefined);
      // Lift the dismissal block synchronously, then leave.
      allowDismiss();
      setBusy(false);
      close();
      toast.showSuccess(createdToastMessage(created, t));
    } catch (err) {
      setBusy(false);
      const code = err instanceof ApiError ? err.code : undefined;
      toast.showError(
        clientLinkErrorMessage(code, t) ??
          apiErrorCopy(err, t, {
            fallbackKey: 'clientLinks.errors.create',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
      );
      if (shouldRefetchPeople(code)) refetchPeople();
    }
  };

  const expiryOptions = CLIENT_LINK_EXPIRY_DAYS.map((days) => ({
    value: String(days),
    label: t('clientLinks.new.days', { count: days }),
  }));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SheetHeader
        title={t('clientLinks.new.title')}
        leftAction={{ label: t('common.cancel'), onPress: close, disabled: busy }}
        rightAction={{
          label: t('clientLinks.new.create'),
          emphasized: true,
          disabled: !ready,
          onPress: () => void onCreate(),
        }}
      />
      {load.status === 'loading' ? (
        <Centered>
          <ActivityIndicator color={theme.text.secondary} />
        </Centered>
      ) : load.status === 'error' ? (
        <Centered>
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button label={t('common.retry')} variant="secondary" size="md" onPress={retryLoad} />
          </Stack>
        </Centered>
      ) : roles.length === 0 ? (
        <Centered>
          <WithPageIllustration kind="monitor" align="center">
            <Stack gap={2} style={{ alignItems: 'center' }}>
              <Text variant="title3" align="center">
                {t('clientLinks.new.noShortlistTitle')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {t('clientLinks.new.noShortlistBody')}
              </Text>
            </Stack>
          </WithPageIllustration>
        </Centered>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[4],
              paddingBottom: space[12],
              gap: space[6],
            }}
          >
            <WithPageIllustration kind="monitor">
              <Input
                label={t('clientLinks.new.name')}
                helper={t('clientLinks.new.nameHelper')}
                value={name}
                onChangeText={setCustomName}
                maxLength={CLIENT_LINK_NAME_MAX}
                returnKeyType="done"
                editable={!busy}
              />
            </WithPageIllustration>

            <ListGroup>
              {roles.length > 1 ? (
                <ListRow
                  title={t('clientLinks.new.role')}
                  value={role?.title ?? t('clientLinks.new.pickRole')}
                  disabled={busy}
                  onPress={pickRole}
                />
              ) : (
                <ListRow kind="fact" title={t('clientLinks.new.role')} value={role?.title ?? ''} />
              )}
            </ListGroup>

            {!peopleState || peopleState.roleId !== roleId ? (
              <ActivityIndicator color={theme.text.secondary} />
            ) : peopleState.status === 'error' ? (
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <Text variant="callout" tone="secondary" align="center">
                  {peopleState.message}
                </Text>
                <Button label={t('common.retry')} variant="secondary" size="md" onPress={refetchPeople} />
              </Stack>
            ) : people.length === 0 ? (
              <Text variant="callout" tone="secondary" align="center">
                {t('clientLinks.new.noPeople')}
              </Text>
            ) : (
              <ListGroup header={t('clientLinks.new.people')} footer={t('clientLinks.new.peopleFooter')}>
                {people.map((p, index) => (
                  <PersonPickRow
                    key={p.applicationId}
                    name={p.name}
                    hint={
                      p.folder === 'shortlist'
                        ? t('clientLinks.new.folderShortlist')
                        : t('clientLinks.new.folderToReview')
                    }
                    checked={p.checked}
                    position={positionOf(people, index)}
                    canMoveUp={canMoveChecked(people, index, -1)}
                    canMoveDown={canMoveChecked(people, index, 1)}
                    disabled={busy}
                    onToggle={() => onToggle(p.applicationId)}
                    onMoveUp={() => onMove(index, -1)}
                    onMoveDown={() => onMove(index, 1)}
                  />
                ))}
              </ListGroup>
            )}

            <ListGroup header={t('clientLinks.new.include')}>
              <SwitchRow
                title={t('clientLinks.new.photos')}
                value={includePhotos}
                disabled={busy}
                onValueChange={setIncludePhotos}
              />
              <SwitchRow
                title={t('clientLinks.new.tapes')}
                value={includeTapes}
                disabled={busy}
                onValueChange={setIncludeTapes}
              />
              <SwitchRow
                title={t('clientLinks.new.notes')}
                hint={t('clientLinks.new.notesHint')}
                value={includeNotes}
                disabled={busy}
                onValueChange={setIncludeNotes}
              />
              <SwitchRow
                title={t('clientLinks.new.pin')}
                hint={t('clientLinks.new.pinHint')}
                value={requirePin}
                disabled={busy}
                onValueChange={setRequirePin}
              />
            </ListGroup>

            <Stack gap={2}>
              <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
                {t('clientLinks.new.expiresAfter')}
              </Text>
              <Segment
                value={String(expiresInDays)}
                options={expiryOptions}
                widths="content"
                onChange={(value) => {
                  const days = CLIENT_LINK_EXPIRY_DAYS.find((d) => String(d) === value);
                  if (days) setExpiresInDays(days);
                }}
              />
            </Stack>

            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] }}
            >
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <LockGlyph size={14} color={theme.text.secondary} />
              </View>
              <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
                {t('clientLinks.new.footnote')}
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
      {children}
    </View>
  );
}

// Its confirm sheet is hosted inside the modal (see withScreenConfirmSheet).
export default withProducerRoute(withScreenConfirmSheet(NewClientLinkSheet));
