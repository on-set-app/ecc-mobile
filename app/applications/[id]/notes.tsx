import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import {
  Button,
  Input,
  ListGroup,
  SheetHeader,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  createApplicationNote,
  deleteApplicationNote,
  listApplicationNotes,
} from '@/src/lib/application-note-client';
import {
  canAddNote,
  noteDeleteWasGone,
  noteTimeLabel,
  sortNotesNewestFirst,
  trimmedNote,
  withNote,
  withoutNote,
} from '@/src/lib/applicant-notes';
import { publishNoteCount } from '@/src/lib/applicant-notes-events';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import { isolate } from '@/src/lib/bidi';
import { readApplicantProject } from '@/src/lib/applicant-project';
import { getApplication } from '@/src/lib/application-client';
import {
  canDeleteNote,
  isProjectTeamRefusal,
  noteAuthorLabel,
  noteIsPrivate,
  notesHaveTeammates,
  projectPermissionOf,
} from '@/src/lib/project-team';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { appDeferredCommits, UNDO_COMMIT_DELAY_MS } from '@/src/lib/deferred-commit';
import { LockGlyph } from '@/src/screens/applicant-notes/NoteGlyphs';
import { NoteRow } from '@/src/screens/applicant-notes/NoteRow';
import {
  APPLICATION_NOTE_LIMIT_CODE,
  APPLICATION_NOTE_MAX_LENGTH,
  type ApplicationNoteView,
} from '@/src/shared/dto/application-note';
import { projectPermissionAllows } from '@/src/shared/constants/project-team';
import type { ProjectPermission } from '@/src/shared/enums';

// =============================================================================
// R-16 Private notes (producer) — a modal sheet over R-12.
// -----------------------------------------------------------------------------
// `?id=<applicationId>&name=<first name>&projectId=<a hint>`. Cancel
// leading, Add trailing
// (disabled while the field is blank or saving). Add saves, dismisses and
// says "Note added". Below the field, the producer's notes newest first, each
// with a trash button: the row goes at once and the delete is held for the
// Undo window (appDeferredCommits), then sent; a failed delete puts it back.
//
// Private from the talent: the server returns them to the project team only
// (UX phase B6), never to the talent. The helper under the field says so,
// once. Once a teammate has written, each row names its author ("You" or
// their company). A viewer reads without the field; the trash shows on the
// caller's own notes, and on everyone's for the owner (the matrix). The
// sheet reads the permission itself (application, then its project): until
// then neither the field nor a trash shows, and a failed read stays
// read-only with Try again.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready' };

function ApplicantNotesSheet() {
  const { id, name, projectId } = useLocalSearchParams<{
    id: string;
    name?: string;
    projectId?: string;
  }>();
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [notes, setNotes] = useState<ApplicationNoteView[]>([]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  // The caller's permission on the applicant's project: null until read.
  const [permission, setPermission] = useState<ProjectPermission | null>(null);
  const [permissionFailed, setPermissionFailed] = useState(false);
  const [permissionRead, setPermissionRead] = useState(0);
  const canWrite = permission !== null && projectPermissionAllows(permission, 'NOTE_WRITE');

  // A delete can finish after the sheet has gone (unmount flushes pending
  // commits); results then only feed the count R-12 shows.
  const mountedRef = useRef(true);
  // How many notes the server holds, once known. Published after every
  // successful write so R-12's "2 notes" follows a delayed delete.
  const serverCountRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const close = useCallback(() => {
    const fallback = (id ? `/applications/${id}` : '/(tabs)/projects') as Href;
    safeBack(router, fallback);
  }, [id, router]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    listApplicationNotes(id)
      .then((result) => {
        if (!active) return;
        serverCountRef.current = result.items.length;
        setNotes(
          sortNotesNewestFirst(result.items.filter((n) => !appDeferredCommits.isPending(noteUndoKey(n.id)))),
        );
        setLoad({ status: 'ready' });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoad({
          status: 'error',
          message: apiErrorCopy(err, t, {
            fallbackKey: 'applicantNotes.errors.load',
            audience: API_ERROR_AUDIENCES.PRODUCER,
          }),
        });
      });
    return () => {
      active = false;
    };
  }, [id, t]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    getApplication(id)
      .then((app) => readApplicantProject(app.roleId, projectId ?? null))
      .then((found) => {
        if (!active) return;
        setPermission(found ? projectPermissionOf(found.project) : null);
        setPermissionFailed(found === null);
      })
      .catch(() => {
        if (active) setPermissionFailed(true);
      });
    return () => {
      active = false;
    };
  }, [id, projectId, permissionRead]);

  const adjustServerCount = useCallback(
    (delta: number) => {
      if (!id || serverCountRef.current === null) return;
      serverCountRef.current = Math.max(0, serverCountRef.current + delta);
      publishNoteCount(id, serverCountRef.current);
    },
    [id],
  );

  const onAdd = async () => {
    if (!id || !canAddNote(draft, saving)) return;
    setSaving(true);
    try {
      const created = await createApplicationNote(id, trimmedNote(draft));
      adjustServerCount(1);
      // Pilot R-16: "Note added · Undo". The sheet is closed by then, so Undo
      // deletes straight away (no second toast) and updates R-12's count.
      toast.showSuccess(t('applicantNotes.added'), {
        action: {
          label: t('common.undo'),
          onPress: () => {
            deleteApplicationNote(id, created.id)
              .then(() => adjustServerCount(-1))
              .catch((err: unknown) => {
                if (noteDeleteWasGone(err)) adjustServerCount(-1);
                else toast.showError(t('applicantNotes.errors.delete'));
              });
          },
        },
      });
      close();
    } catch (err) {
      toast.showError(
        err instanceof ApiError && err.code === APPLICATION_NOTE_LIMIT_CODE
          ? t('applicantNotes.errors.limit')
          : apiErrorCopy(err, t, {
              fallbackKey: 'applicantNotes.errors.save',
              audience: API_ERROR_AUDIENCES.PRODUCER,
            }),
      );
      // A block closed the application, or the caller's permission changed:
      // back to it, which re-reads on focus.
      if (isApplicationClosedError(err) || isProjectTeamRefusal(err)) close();
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const putBack = useCallback((note: ApplicationNoteView) => {
    if (mountedRef.current) setNotes((prev) => withNote(prev, note));
  }, []);

  const commitDelete = useCallback(
    async (note: ApplicationNoteView) => {
      if (!id) return;
      try {
        await deleteApplicationNote(id, note.id);
        adjustServerCount(-1);
      } catch (err) {
        // Gone for this reader (deleted, or one they can't see): the list is
        // right as it is, and the count drops with it. No error.
        if (noteDeleteWasGone(err)) {
          adjustServerCount(-1);
          return;
        }
        putBack(note);
        toast.showError(t('applicantNotes.errors.delete'));
      }
    },
    [adjustServerCount, id, putBack, t, toast],
  );

  const onDelete = (note: ApplicationNoteView) => {
    setNotes((prev) => withoutNote(prev, note.id));
    appDeferredCommits.schedule(noteUndoKey(note.id), () => void commitDelete(note), UNDO_COMMIT_DELAY_MS);
    toast.showSuccess(t('applicantNotes.deleted'), {
      action: {
        label: t('common.undo'),
        onPress: () => {
          if (appDeferredCommits.cancel(noteUndoKey(note.id))) putBack(note);
        },
      },
    });
  };

  const showAuthors = notesHaveTeammates(notes);
  const title = name
    ? t('applicantNotes.title', { name: isolate(name) })
    : t('applicantNotes.titleNoName');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SheetHeader
        title={title}
        titleIcon={<LockGlyph color={theme.text.primary} />}
        leftAction={{ label: t('common.cancel'), onPress: close }}
        rightAction={
          canWrite
            ? {
                label: t('applicantNotes.add'),
                emphasized: true,
                disabled: !canAddNote(draft, saving),
                onPress: () => void onAdd(),
              }
            : undefined
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[4],
            paddingBottom: space[16],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <WithPageIllustration kind="notebook">
              {canWrite ? (
                <Input
                  label={t('applicantNotes.fieldLabel')}
                  placeholder={t('applicantNotes.placeholder')}
                  helper={t('applicantNotes.helper')}
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  maxLength={APPLICATION_NOTE_MAX_LENGTH}
                  editable={!saving}
                />
              ) : permissionFailed ? (
                <View accessibilityLiveRegion="polite" style={{ gap: space[2], alignItems: 'flex-start' }}>
                  <Text variant="callout" tone="secondary">
                    {t('applications.producer.contextFailed')}
                  </Text>
                  <Button
                    label={t('common.retry')}
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      setPermissionFailed(false);
                      setPermissionRead((n) => n + 1);
                    }}
                  />
                </View>
              ) : permission !== null ? (
                <Text variant="callout" tone="secondary">
                  {t('applicantNotes.readOnly')}
                </Text>
              ) : (
                // Reading the permission: room for the field, nothing to act on.
                <View />
              )}
            </WithPageIllustration>
            {load.status === 'loading' ? (
              <ActivityIndicator color={theme.text.secondary} />
            ) : load.status === 'error' ? (
              <Text variant="callout" tone="secondary" align="center">
                {load.message}
              </Text>
            ) : notes.length > 0 ? (
              <ListGroup>
                {notes.map((note) => (
                  <NoteRow
                    key={note.id}
                    body={note.body}
                    author={noteAuthorLabel(note, showAuthors, t)}
                    when={noteTimeLabel(note.createdAt, lang, t)}
                    onDelete={
                      permission !== null && canDeleteNote(note, permission) ? () => onDelete(note) : undefined
                    }
                    privateToAuthor={noteIsPrivate(note)}
                  />
                ))}
              </ListGroup>
            ) : null}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}


const noteUndoKey = (id: string): string => `application-note-${id}`;

export default withProducerRoute(ApplicantNotesSheet);
