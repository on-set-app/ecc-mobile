import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import {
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
  noteTimeLabel,
  sortNotesNewestFirst,
  trimmedNote,
  withNote,
  withoutNote,
} from '@/src/lib/applicant-notes';
import { publishNoteCount } from '@/src/lib/applicant-notes-events';
import { isApplicationClosedError } from '@/src/lib/application-error-codes';
import { isolate } from '@/src/lib/bidi';
import { canDeleteNote, isProjectTeamRefusal, noteAuthorLabel, notesHaveTeammates } from '@/src/lib/project-team';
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
import { ProjectPermissionValues, type ProjectPermission } from '@/src/shared/enums';

// =============================================================================
// R-16 Private notes (producer) — a modal sheet over R-12.
// -----------------------------------------------------------------------------
// `?id=<applicationId>&name=<first name>&permission=<the caller's permission
// on the project>`. Cancel leading, Add trailing
// (disabled while the field is blank or saving). Add saves, dismisses and
// says "Note added". Below the field, the producer's notes newest first, each
// with a trash button: the row goes at once and the delete is held for the
// Undo window (appDeferredCommits), then sent; a failed delete puts it back.
//
// Private from the talent: the server returns them to the project team only
// (UX phase B6), never to the talent. The helper under the field says so,
// once. Once a teammate has written, each row names its author ("You" or
// their company). A viewer reads without the field; the trash shows on the
// caller's own notes, and on everyone's for the owner (the matrix).
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready' };

const NOT_FOUND_STATUS = 404;

function ApplicantNotesSheet() {
  const { id, name, permission: permissionParam } = useLocalSearchParams<{
    id: string;
    name?: string;
    permission?: string;
  }>();
  // Absent (an older server, or R-12 before its project loaded): the owner's
  // view, and the server decides.
  const permission: ProjectPermission = ProjectPermissionValues.find((p) => p === permissionParam) ?? 'OWNER';
  const canWrite = projectPermissionAllows(permission, 'NOTE_WRITE');
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [notes, setNotes] = useState<ApplicationNoteView[]>([]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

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
                if (err instanceof ApiError && err.status === NOT_FOUND_STATUS) return;
                toast.showError(t('applicantNotes.errors.delete'));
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
        // Already gone on the server: the list is right as it is.
        if (err instanceof ApiError && err.status === NOT_FOUND_STATUS) return;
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
              ) : (
                <Text variant="callout" tone="secondary">
                  {t('applicantNotes.readOnly')}
                </Text>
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
                    onDelete={canDeleteNote(note, permission) ? () => onDelete(note) : undefined}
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
