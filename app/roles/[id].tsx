import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  Stack,
  Surface,
  Tag,
  Text,
  useToast,
} from '@/src/design/components';
import { applicationStatusTone } from '@/src/design/status-tones';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight, color, radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { applyToRole } from '@/src/lib/application-client';
import { safeBack } from '@/src/lib/safe-back';
import { getOpenRole } from '@/src/lib/discovery-client';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Talent role detail — Sprint 4.
// -----------------------------------------------------------------------------
// Shows a single role + parent project context. The talent decides whether
// to apply from this screen. Apply opens a modal sheet for an optional
// cover note (≤ 500 chars), then POSTs to the role's applications
// endpoint. On success → routes to the talent's "my applications" tab.
//
// Note: this screen needs the role + project together. The backend doesn't
// yet expose a public `GET /v1/roles/:id` endpoint — we fetch the parent
// project via `GET /v1/projects/:id` (which is currently producer-only) and
// extract the role. For Sprint 4 we route via params, passing the project
// id alongside the role id; Sprint 5 will add a proper public role endpoint.
// =============================================================================

const NOTE_MAX = 500;

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; role: DiscoverRoleView };

export default function RoleDetailScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // projectId is no longer needed — the discovery endpoint joins the project
  // server-side and returns it inside DiscoverRoleView. Kept the route
  // accepting it (for backward-compat with deep links from the old flow)
  // but ignored at the screen level.
  const { id } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const toast = useToast();

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!id) {
      setLoad({ status: 'error', message: t('roles.errors.body') });
      return;
    }
    try {
      // Single talent-side discovery endpoint — returns the role + embedded
      // project. Backend filters to PUBLISHED + open only, so a 404 means
      // the role isn't currently available (closed or project withdrawn).
      const role = await getOpenRole(id);
      setLoad({ status: 'ready', role });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('roles.errors.body');
        setLoad({ status: 'error', message });
      }
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onSubmit = async () => {
    if (!id || submitting) return;
    setSubmitting(true);
    try {
      await applyToRole(id, {
        note: note.trim() || undefined,
        selectedMediaIds: [],
      });
      setSheetOpen(false);
      setNote('');
      // Route to "my applications" so talent sees their newly-submitted app.
      router.replace('/(tabs)/applications' as never);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'APPLICATION_EXISTS') {
          toast.showError(t('applications.errors.alreadyApplied'));
        } else if (err.code === 'APPLICATION_NOT_ALLOWED') {
          toast.showError(t('applications.errors.notAllowed'));
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(t('applications.errors.applyFailed'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (load.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (load.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary">
              {t('roles.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/(tabs)/explore')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const { role } = load;
  const project = role.project;
  // The discovery endpoint already filters to PUBLISHED + open, so any
  // role we successfully fetched here IS open. We keep the variable as
  // documentation for the sticky-CTA branch — and as a defensive check
  // in case future server-side changes return non-open rows.
  const isOpen = true;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/explore')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <DrillInIcon direction="back" size={20} tone="secondary" />
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          // Extra 72pt clears the sticky Apply CTA / status card so the
          // last content line is never clipped behind it.
          paddingBottom: space[16] + 72,
        }}
      >
        <Stack gap={5}>
          {/* HERO — role title + project context */}
          <Stack gap={3}>
            <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {project.title.toUpperCase()}
            </Text>
            <Text variant="display" tone="primary">
              {role.title}
            </Text>
            <Text variant="caption" tone="secondary">
              {[
                t(`projects.role.categoryOptions.${role.category}`),
                role.gender ? t(`projects.role.genderOptions.${role.gender}`) : null,
                role.ageMin && role.ageMax ? `${role.ageMin}–${role.ageMax}` : null,
                role.payStatus === 'PAID' && role.payAmountEgp !== null
                  ? `EGP ${role.payAmountEgp.toLocaleString('en-EG')}`
                  : t(`projects.role.payOptions.${role.payStatus}`, {
                      defaultValue: role.payStatus,
                    }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </Stack>

          <Surface padding={5} radiusKey="lg" variant="solid">
            <Text variant="body" tone="primary">
              {role.description}
            </Text>
          </Surface>
        </Stack>
      </ScrollView>

      {/* Sticky bottom area — three branches:
          1. Already applied → show status (no Apply CTA, can't re-apply)
          2. Open + not applied → Apply CTA opens the sheet
          3. Closed → nothing (the screen still renders for context) */}
      {role.myApplicationStatus !== null ? (
        <View
          style={{
            position: 'absolute',
            bottom: space[5],
            insetInlineStart: space[5],
            insetInlineEnd: space[5],
          }}
        >
          <Surface padding={4} radiusKey="lg" variant="solid">
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
                  {t('applications.alreadyAppliedLabel', {
                    defaultValue: 'YOU APPLIED',
                  })}
                </Text>
                <View style={{ height: 4 }} />
                <View style={{ flexDirection: 'row' }}>
                  <Tag
                    label={t(`applications.status.${role.myApplicationStatus}`, {
                      defaultValue: role.myApplicationStatus,
                    })}
                    tone={applicationStatusTone(role.myApplicationStatus)}
                  />
                </View>
              </View>
            </View>
          </Surface>
        </View>
      ) : isOpen ? (
        <View
          style={{
            position: 'absolute',
            bottom: space[5],
            insetInlineStart: space[5],
            insetInlineEnd: space[5],
          }}
        >
          <Button
            label={t('applications.applyCta')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => setSheetOpen(true)}
          />
        </View>
      ) : null}

      {/* Apply sheet — modal with optional cover note */}
      <ApplySheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        note={note}
        onNoteChange={setNote}
        submitting={submitting}
        onSubmit={onSubmit}
      />
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ApplySheet — bottom-anchored modal, flat ON-SET sheet, optional cover note.
// =============================================================================
function ApplySheet({
  visible,
  onClose,
  note,
  onNoteChange,
  submitting,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  note: string;
  onNoteChange: (next: string) => void;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {/* Keyboard handling: the avoider wraps the WHOLE modal viewport
          so the bottom-anchored sheet rises with the keyboard instead
          of sitting behind it. The inner ScrollView with
          `keyboardShouldPersistTaps="handled"` lets the user keep
          typing while seeing the field above the keyboard, and
          auto-scrolls the focused input into view. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <Pressable
          onPress={onClose}
          style={{
            flex: 1,
            justifyContent: 'flex-end',
            backgroundColor: color.scrim.strong,
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{ backgroundColor: 'transparent' }}
          >
            <View
              style={{
                backgroundColor: theme.surface,
                borderTopLeftRadius: radius.lg,
                borderTopRightRadius: radius.lg,
                paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
              }}
            >
              {/* Grabber */}
              <View
                style={{
                  alignSelf: 'center',
                  width: 36,
                  height: 4,
                  borderRadius: radius.pill,
                  backgroundColor: theme.border,
                  marginTop: space[2],
                }}
              />
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: space[5],
                  paddingTop: space[4],
                }}
                showsVerticalScrollIndicator={false}
              >
                <Stack gap={4}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Pressable onPress={onClose} hitSlop={12}>
                      <Text variant="label" tone="secondary">
                        {t('common.cancel')}
                      </Text>
                    </Pressable>
                    <Text variant="label" tone="primary" weight="600">
                      {t('applications.applyTitle')}
                    </Text>
                    <View style={{ width: 56 }} />
                  </View>
                  <Text variant="body" tone="secondary">
                    {t('applications.applySubtitle')}
                  </Text>
                  <View style={{ gap: space[2] }}>
                    <Text variant="label" tone="secondary">
                      {t('applications.noteLabel')}
                    </Text>
                    <TextInput
                      multiline
                      value={note}
                      onChangeText={(v) => onNoteChange(v.slice(0, NOTE_MAX))}
                      placeholder={t('applications.notePlaceholder')}
                      placeholderTextColor={theme.text.tertiary}
                      textAlignVertical="top"
                      style={{
                        minHeight: 100,
                        backgroundColor: theme.surface,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: theme.border,
                        paddingHorizontal: space[4],
                        paddingVertical: space[3],
                        fontFamily: cairoFontByWeight['400'],
                        fontSize: typography.scale.body.size,
                        lineHeight: typography.scale.body.lineHeight,
                        color: theme.text.primary,
                      }}
                    />
                    {/* Logical end alignment — RN textAlign is physical, so
                        flip per language (same pattern as threads/[id]). */}
                    <Text
                      variant="caption"
                      tone="tertiary"
                      align={lang === 'ar' ? 'left' : 'right'}
                    >
                      {note.length}/{NOTE_MAX}
                    </Text>
                  </View>
                  <Button
                    label={
                      submitting
                        ? t('applications.submitting')
                        : t('applications.submitCta')
                    }
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={submitting}
                    onPress={onSubmit}
                  />
                </Stack>
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
