import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import {
  Button,
  Input,
  ScreenHeader,
  Section,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy, apiErrorReasonKey } from '@/src/lib/api-error-copy';
import { applyToRole } from '@/src/lib/application-client';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import {
  APPLICATION_ERROR_CODES,
  APPLY_PRODUCER_BLOCKED_COPY_KEY,
  isApplyProducerBlockedError,
} from '@/src/lib/application-error-codes';
import { getOpenRole } from '@/src/lib/discovery-client';
import { redactedFields } from '@/src/lib/redaction-notice';
import { roleApplyState } from '@/src/lib/role-apply-gate';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import { DetailShell } from '@/src/screens/detail/DetailShell';
import { noteApplicationSent } from '@/src/screens/notifications/use-notifications-off-tip';
import { ConflictNotice } from '@/src/screens/schedule/ConflictNotice';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Apply to role — pushed from the role page once its fit check is past.
// The role it is for, a clash with the talent's calendar (a warning, never
// a block), the optional message (≤ 500 characters), the privacy line, the
// two stored ticks (contract B5) and Submit application, which waits for
// both. Sent → the confirmation (roles/[id]/applied), which
// replaces this screen so Back returns to the role.
// =============================================================================

const NOTE_MAX = 500;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; role: DiscoverRoleView };

function ApplyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Contract B5: available for the dates, share the profile. Sent with the
  // application at the version shown; a failed send keeps them ticked, and
  // a sent one leaves this screen.
  const ticks = useConsentTicks(CONSENT_TICKS_FOR.apply);

  useEffect(() => {
    let live = true;
    getOpenRole(id)
      .then((role) => live && setLoad({ status: 'ready', role }))
      .catch(
        (err: unknown) =>
          live &&
          setLoad({ status: 'error', message: apiErrorCopy(err, t, { fallbackKey: 'roles.errors.body' }) }),
      );
    return () => {
      live = false;
    };
  }, [id, t]);

  const goBack = () => safeBack(router, '/(tabs)/explore');

  const onSubmit = async () => {
    if (submitting || !ticks.complete) return;
    setSubmitting(true);
    try {
      const sentNote = note.trim() || undefined;
      const application = await applyToRole(id, {
        note: sentNote,
        selectedMediaIds: [],
        consents: ticks.consents(),
      });
      // A note whose contact details were hidden says so.
      if (redactedFields({ note: sentNote }, { note: application.note }).length > 0) {
        toast.showInfo(t('applications.applySuccessRedacted'));
      }
      // The applications list may now offer its notifications-off tip.
      noteApplicationSent();
      router.replace({ pathname: '/roles/[id]/applied', params: { id } } as never);
    } catch (err) {
      if (isApplyProducerBlockedError(err)) {
        // The talent blocked this producer: say so, and offer the way back
        // (unblocking lets them apply again).
        toast.showError(t(APPLY_PRODUCER_BLOCKED_COPY_KEY), {
          action: {
            label: t('blockedList.title'),
            onPress: () => router.push('/blocked-accounts' as never),
          },
        });
      } else if (err instanceof ApiError && err.code === APPLICATION_ERROR_CODES.NotAllowed) {
        // B7: a role for guardian-managed minors (or for adults) says who
        // it is for; any other refusal keeps the line it had.
        toast.showError(t(apiErrorReasonKey(err) ?? 'applications.errors.notAllowed'));
      } else {
        // APPLICATION_EXISTS, ROLE_NOT_OPEN (deadline passed, call closed,
        // producer gone) and the rest map to localized copy.
        toast.showError(apiErrorCopy(err, t, { fallbackKey: 'applications.errors.applyFailed' }));
        // The role is no longer open: back to its page, which re-reads it.
        if (err instanceof ApiError && err.code === APPLICATION_ERROR_CODES.RoleNotOpen) goBack();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const header = <ScreenHeader title={t('applications.applyTitle')} onBack={goBack} />;

  return (
    <DetailShell>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[10],
            gap: space[4],
          }}
        >
          {header}
          {load.status === 'loading' ? (
            <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
              <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
            </View>
          ) : load.status === 'error' ? (
            <View style={{ gap: space[4], alignItems: 'center', paddingVertical: space[8] }}>
              <Text variant="callout" tone="secondary" align="center" accessibilityLiveRegion="polite">
                {load.message}
              </Text>
              <Button label={t('common.back')} variant="secondary" size="md" onPress={goBack} />
            </View>
          ) : roleApplyState({
              myApplicationStatus: load.role.myApplicationStatus,
              shootEnd: load.role.project.shootEnd,
              applyDeadline: load.role.project.applyDeadline,
            }) !== 'open' ? (
            // Applied already, shoot over or deadline passed (an old link, or
            // the role changed since the role page was read): nothing to send.
            <View style={{ gap: space[4], alignItems: 'center', paddingVertical: space[8] }}>
              <Text variant="callout" tone="secondary" align="center" accessibilityLiveRegion="polite">
                {t('roles.apply.notOpen')}
              </Text>
              <Button label={t('common.back')} variant="secondary" size="md" onPress={goBack} />
            </View>
          ) : (
            <>
              {/* The role this is for, once. */}
              <Surface padding={4} style={{ gap: space[1] }}>
                <Text variant="title3" uiDirection>
                  {load.role.title}
                </Text>
                <Text variant="callout" tone="secondary" uiDirection>
                  {load.role.project.title}
                </Text>
              </Surface>

              {/* A clash one step before the commit; Submit stays enabled. */}
              <ConflictNotice conflict={load.role.conflict} />

              <Section title={t('roles.apply.yourApplication')}>
                <Input
                  label={t('roles.apply.noteLabel')}
                  multiline
                  value={note}
                  onChangeText={(v) => setNote(v.slice(0, NOTE_MAX))}
                  placeholder={t('applications.notePlaceholder')}
                  textAlignVertical="top"
                  style={{ minHeight: size.textArea }}
                  helper={t('roles.apply.noteHint')}
                />
                <Text variant="footnote" tone="secondary" tabular align="end">
                  {`${note.length} / ${NOTE_MAX}`}
                </Text>
              </Section>

              <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[1] }}>
                {t('roles.apply.privacyNote')}
              </Text>

              <ConsentTicks ticks={ticks} disabled={submitting} />

              <Button
                label={submitting ? t('applications.submitting') : t('roles.apply.send')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={submitting || !ticks.complete}
                accessibilityHint={ticks.complete ? undefined : t('consents.tickToContinue')}
                onPress={() => void onSubmit()}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </DetailShell>
  );
}

export default withTalentRoute(ApplyScreen);
