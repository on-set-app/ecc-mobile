import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  Chip,
  GlassBackdrop,
  Input,
  Segment,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { addRole, updateRole } from '@/src/lib/role-client';
import {
  AddRoleInput,
  UpdateRoleInput,
  type RoleView,
} from '@/src/shared/dto/project';
import {
  DialectValues,
  GenderValues,
  PayStatusValues,
  TalentCategoryValues,
  type Dialect,
  type Gender,
  type PayStatus,
  type TalentCategory,
} from '@/src/shared/enums';

// =============================================================================
// RoleBuilderForm — full-screen modal route. Two modes:
//   /projects/[id]/role-builder                      → create
//   /projects/[id]/role-builder?roleId=<id>          → edit
//
// Five eyebrow-grouped sections: basics / specs / skills+dialects / pay /
// description. payAmountEgp Input only mounts when payStatus === 'PAID'
// (the conditional render is the source of truth — no animation needed
// for Sprint 2; the explicit-null patch on submit guarantees the merged
// invariant is never violated).
//
// Error surfacing:
//   400 (Zod, server or client) → field-level error props
//   409 (cross-state)           → bottom error band with colloquial preamble
// =============================================================================

interface FormState {
  titleAr: string;
  titleEn: string;
  headcount: string; // string in form, parsed to number on submit
  gender: Gender | null;
  ageMin: string;
  ageMax: string;
  category: TalentCategory | null;
  requiredSkills: string[];
  skillDraft: string; // staging buffer for the chip-input
  dialects: Set<Dialect>;
  payStatus: PayStatus;
  payAmountEgp: string;
  descriptionAr: string;
  descriptionEn: string;
}

// Factory — never share mutable references (Set, []) across mounts. A const
// at module scope would be reused as the same reference across every
// useState(initial) call, leaking mutations between concurrent role-builder
// screens or between mount/unmount/remount cycles.
const makeInitialForm = (): FormState => ({
  titleAr: '',
  titleEn: '',
  headcount: '1',
  gender: null,
  ageMin: '',
  ageMax: '',
  category: null,
  requiredSkills: [],
  skillDraft: '',
  dialects: new Set(),
  payStatus: 'PAID',
  payAmountEgp: '',
  descriptionAr: '',
  descriptionEn: '',
});

function roleViewToForm(role: RoleView): FormState {
  return {
    titleAr: role.titleAr,
    titleEn: role.titleEn ?? '',
    headcount: String(role.headcount),
    gender: role.gender,
    ageMin: role.ageMin !== null ? String(role.ageMin) : '',
    ageMax: role.ageMax !== null ? String(role.ageMax) : '',
    category: role.category,
    requiredSkills: [...role.requiredSkills],
    skillDraft: '',
    dialects: new Set(role.dialects),
    payStatus: role.payStatus,
    payAmountEgp: role.payAmountEgp !== null ? String(role.payAmountEgp) : '',
    descriptionAr: role.descriptionAr,
    descriptionEn: role.descriptionEn ?? '',
  };
}

type FieldErrors = Partial<Record<keyof FormState | 'general', string>>;

export default function RoleBuilderScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { id, roleId } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const isEdit = Boolean(roleId);

  const [form, setForm] = useState<FormState>(makeInitialForm);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [bandError, setBandError] = useState<string | null>(null);
  const seededRef = useRef(false);

  // Load existing role on edit mode (find within the project's roles array).
  const seedFromServer = useCallback(async () => {
    if (!isEdit || !id || !roleId || seededRef.current) return;
    try {
      const project = await getProject(id);
      const role = project.roles.find((r) => r.id === roleId);
      if (!role) {
        setBandError(t('projects.role.errors.notFound'));
        setLoading(false);
        return;
      }
      setForm(roleViewToForm(role));
      seededRef.current = true;
    } catch (err) {
      setBandError(err instanceof ApiError ? err.message : t('projects.role.errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [id, roleId, isEdit, t]);

  useFocusEffect(
    useCallback(() => {
      void seedFromServer();
    }, [seedFromServer]),
  );

  // ---------------------------------------------------------------------------
  // Form helpers
  // ---------------------------------------------------------------------------
  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const { [key]: _drop, ...rest } = prev;
      return rest;
    });
  }, []);

  const toggleDialect = useCallback((d: Dialect) => {
    setForm((prev) => {
      const next = new Set(prev.dialects);
      if (next.has(d)) next.delete(d);
      else if (next.size < 5) next.add(d);
      return { ...prev, dialects: next };
    });
  }, []);

  const addSkill = useCallback(() => {
    setForm((prev) => {
      const trimmed = prev.skillDraft.trim();
      if (!trimmed) return prev;
      if (prev.requiredSkills.length >= 20) return prev;
      if (prev.requiredSkills.includes(trimmed)) return { ...prev, skillDraft: '' };
      return {
        ...prev,
        requiredSkills: [...prev.requiredSkills, trimmed.slice(0, 60)],
        skillDraft: '',
      };
    });
  }, []);

  const removeSkill = useCallback((skill: string) => {
    setForm((prev) => ({
      ...prev,
      requiredSkills: prev.requiredSkills.filter((s) => s !== skill),
    }));
  }, []);

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------
  // Intermediate raw shape — superset of AddRoleInput. The edit path needs
  // `payAmountEgp: number | null` (to clear the column when flipping away
  // from PAID), while the create path needs `number | undefined` (PAID's
  // amount or absent). Each consumer parses with its own Zod schema.
  type RawPatch = Omit<AddRoleInput, 'payAmountEgp'> & {
    payAmountEgp: number | null | undefined;
  };

  const buildPatch = (): { ok: true; patch: RawPatch } | { ok: false; errors: FieldErrors } => {
    const errors: FieldErrors = {};
    if (form.titleAr.trim().length < 2 || form.titleAr.trim().length > 120) {
      errors.titleAr = t('projects.role.errors.titleAr');
    }
    if (!form.category) {
      errors.category = t('projects.role.errors.category');
    }
    const headcount = Number.parseInt(form.headcount, 10);
    if (!Number.isFinite(headcount) || headcount < 1 || headcount > 99) {
      errors.headcount = t('projects.role.errors.headcount');
    }
    const ageMin = form.ageMin.trim() ? Number.parseInt(form.ageMin, 10) : undefined;
    const ageMax = form.ageMax.trim() ? Number.parseInt(form.ageMax, 10) : undefined;
    if (
      (ageMin !== undefined && (Number.isNaN(ageMin) || ageMin < 0 || ageMin > 120)) ||
      (ageMax !== undefined && (Number.isNaN(ageMax) || ageMax < 0 || ageMax > 120)) ||
      (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax)
    ) {
      errors.ageMin = t('projects.role.errors.ageRange');
      errors.ageMax = t('projects.role.errors.ageRange');
    }
    if (form.descriptionAr.trim().length < 10 || form.descriptionAr.trim().length > 5000) {
      errors.descriptionAr = t('projects.role.errors.descriptionAr');
    }
    let payAmountEgp: number | null = null;
    if (form.payStatus === 'PAID') {
      const v = Number.parseInt(form.payAmountEgp, 10);
      // PAID + 0 EGP is a data-quality contradiction (the producer either
      // means UNPAID or hasn't entered the amount yet); require a positive
      // amount. Backend allows nonnegative but UX should not surface 0 EGP
      // listings as "PAID".
      if (!Number.isFinite(v) || v <= 0 || v > 10_000_000) {
        errors.payAmountEgp = t('projects.role.errors.payAmount');
      } else {
        payAmountEgp = v;
      }
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };

    const patch: RawPatch = {
      titleAr: form.titleAr.trim(),
      titleEn: form.titleEn.trim() ? form.titleEn.trim() : null,
      headcount,
      gender: form.gender ?? undefined,
      ageMin,
      ageMax,
      // safe — guarded above
      category: form.category as TalentCategory,
      requiredSkills: form.requiredSkills,
      dialects: Array.from(form.dialects),
      payStatus: form.payStatus,
      payAmountEgp: form.payStatus === 'PAID' ? (payAmountEgp ?? undefined) : undefined,
      descriptionAr: form.descriptionAr.trim(),
      descriptionEn: form.descriptionEn.trim() ? form.descriptionEn.trim() : null,
    };
    return { ok: true, patch };
  };

  const onSubmit = async () => {
    if (!id) return;
    setBandError(null);
    setFieldErrors({});

    const built = buildPatch();
    if (!built.ok) {
      setFieldErrors(built.errors);
      return;
    }

    setSubmitting(true);
    try {
      if (isEdit && roleId) {
        // For PATCH we explicitly send payAmountEgp: null when not PAID so the
        // merged-state invariant on the server can never be tripped by a
        // flip-without-clear. This matches §3.11 of the UX spec.
        const updatePatch = UpdateRoleInput.parse({
          ...built.patch,
          payAmountEgp:
            built.patch.payStatus === 'PAID'
              ? built.patch.payAmountEgp ?? null
              : null,
          // Strip default-only fields where they happen to equal the original;
          // sending all is safe (the backend handles partial cleanly), but
          // omitting nulls for optional fields keeps the patch tighter.
        });
        await updateRole(roleId, updatePatch);
      } else {
        const createPatch = AddRoleInput.parse(built.patch);
        await addRole(id, createPatch);
      }
      router.back();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setBandError(t('projects.role.errors.crossState', { detail: err.message }));
        } else if (err.status === 400) {
          // Server-side Zod echo — surface as band fallback if we can't map.
          setBandError(err.message);
        } else if (err.status === 404) {
          setBandError(t('projects.role.errors.notFound'));
        } else {
          setBandError(err.message);
        }
      } else {
        setBandError(
          isEdit
            ? t('projects.role.errors.saveEdit')
            : t('projects.role.errors.saveCreate'),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  if (loading) {
    return (
      <GlassBackdrop intensity="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  return (
    <GlassBackdrop>
      {/* Header sliver — modals don't show step counter, just title + cancel */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[3],
          paddingBottom: space[3],
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text variant="label" tone="secondary">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {(isEdit
            ? t('projects.role.modal.editTitle')
            : t('projects.role.modal.createTitle')).toUpperCase()}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: space[10],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={5}>
            {/* SECTION 1 — basics ----------------------------------------- */}
            <SectionHeader label={t('projects.role.section.basics')} />
            <Stack gap={3}>
              <Input
                label={t('projects.role.titleArLabel')}
                placeholder={t('projects.role.titleArPlaceholder')}
                value={form.titleAr}
                onChangeText={(v) => setField('titleAr', v)}
                maxLength={120}
                error={fieldErrors.titleAr}
              />
              <Input
                label={t('projects.role.titleEnLabel')}
                placeholder={t('projects.role.titleEnPlaceholder')}
                value={form.titleEn}
                onChangeText={(v) => setField('titleEn', v)}
                maxLength={120}
                helper={t('common.optional')}
              />
              <Input
                label={t('projects.role.headcountLabel')}
                value={form.headcount}
                onChangeText={(v) => setField('headcount', v.replace(/[^\d]/g, '').slice(0, 2))}
                keyboardType="numeric"
                helper={t('projects.role.headcountHelper')}
                error={fieldErrors.headcount}
              />
            </Stack>

            {/* SECTION 2 — specs ------------------------------------------ */}
            <SectionHeader label={t('projects.role.section.specs')} />
            <Stack gap={4}>
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.genderLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {GenderValues.map((g) => (
                    <Chip
                      key={g}
                      label={t(`projects.role.genderOptions.${g}`)}
                      selected={form.gender === g}
                      onPress={() => setField('gender', g)}
                    />
                  ))}
                  <Chip
                    label={t('projects.role.genderUnset')}
                    selected={form.gender === null}
                    onPress={() => setField('gender', null)}
                  />
                </View>
              </Stack>

              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.ageLabel')}
                </Text>
                <Stack direction="row" gap={3}>
                  <View style={{ flex: 1 }}>
                    <Input
                      placeholder={t('projects.role.ageMinPlaceholder')}
                      value={form.ageMin}
                      onChangeText={(v) =>
                        setField('ageMin', v.replace(/[^\d]/g, '').slice(0, 3))
                      }
                      keyboardType="numeric"
                      error={fieldErrors.ageMin}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Input
                      placeholder={t('projects.role.ageMaxPlaceholder')}
                      value={form.ageMax}
                      onChangeText={(v) =>
                        setField('ageMax', v.replace(/[^\d]/g, '').slice(0, 3))
                      }
                      keyboardType="numeric"
                      error={fieldErrors.ageMax}
                    />
                  </View>
                </Stack>
              </Stack>

              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.categoryLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {TalentCategoryValues.map((c) => (
                    <Chip
                      key={c}
                      label={t(`projects.role.categoryOptions.${c}`)}
                      selected={form.category === c}
                      onPress={() => setField('category', c)}
                    />
                  ))}
                </View>
                {fieldErrors.category ? (
                  <Text variant="caption" tone="danger">
                    {fieldErrors.category}
                  </Text>
                ) : null}
              </Stack>
            </Stack>

            {/* SECTION 3 — skills + dialects ------------------------------- */}
            <SectionHeader label={t('projects.role.section.skillsDialects')} />
            <Stack gap={4}>
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.skillsLabel')}
                </Text>
                <Stack direction="row" gap={2} align="flex-end">
                  <View style={{ flex: 1 }}>
                    <Input
                      placeholder={t('projects.role.skillsPlaceholder')}
                      value={form.skillDraft}
                      onChangeText={(v) => setField('skillDraft', v.slice(0, 60))}
                      onSubmitEditing={addSkill}
                      returnKeyType="done"
                      blurOnSubmit={false}
                    />
                  </View>
                  <Button
                    label={t('projects.role.skillsAdd')}
                    variant="secondary"
                    size="md"
                    onPress={addSkill}
                    disabled={!form.skillDraft.trim() || form.requiredSkills.length >= 20}
                  />
                </Stack>
                {form.requiredSkills.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    {form.requiredSkills.map((s) => (
                      <Pressable key={s} onPress={() => removeSkill(s)} hitSlop={4}>
                        <Chip label={`${s}  ✕`} selected size="sm" />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <Text variant="caption" tone="tertiary">
                  {t('projects.role.skillsHelper')}
                </Text>
              </Stack>

              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.dialectsLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {DialectValues.map((d) => {
                    const selected = form.dialects.has(d);
                    const lockOut = !selected && form.dialects.size >= 5;
                    return (
                      <Chip
                        key={d}
                        label={t(`projects.role.dialectOptions.${d}`)}
                        selected={selected}
                        disabled={lockOut}
                        onPress={() => toggleDialect(d)}
                      />
                    );
                  })}
                </View>
                <Text variant="caption" tone="tertiary">
                  {t('projects.role.dialectsHelper')}
                </Text>
              </Stack>
            </Stack>

            {/* SECTION 4 — pay ------------------------------------------- */}
            <SectionHeader label={t('projects.role.section.pay')} />
            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('projects.role.payStatusLabel')}
              </Text>
              <Segment<PayStatus>
                value={form.payStatus}
                onChange={(v) => {
                  setField('payStatus', v);
                  if (v !== 'PAID') setField('payAmountEgp', '');
                }}
                options={PayStatusValues.map((v) => ({
                  value: v,
                  label: t(`projects.role.payStatus.${v}`),
                }))}
              />
              {form.payStatus === 'PAID' ? (
                <Input
                  label={t('projects.role.payAmountLabel')}
                  prefix="ج.م"
                  value={form.payAmountEgp}
                  onChangeText={(v) =>
                    setField('payAmountEgp', v.replace(/[^\d]/g, '').slice(0, 8))
                  }
                  keyboardType="numeric"
                  helper={t('projects.role.payAmountHelper')}
                  error={fieldErrors.payAmountEgp}
                />
              ) : null}
            </Stack>

            {/* SECTION 5 — description ----------------------------------- */}
            <SectionHeader label={t('projects.role.section.description')} />
            <Stack gap={3}>
              <Input
                label={t('projects.role.descriptionArLabel')}
                placeholder={t('projects.role.descriptionArPlaceholder')}
                value={form.descriptionAr}
                onChangeText={(v) => setField('descriptionAr', v.slice(0, 5000))}
                multiline
                style={{ minHeight: 100, paddingTop: space[3] }}
                error={fieldErrors.descriptionAr}
              />
              <Input
                label={t('projects.role.descriptionEnLabel')}
                placeholder={t('projects.role.descriptionEnPlaceholder')}
                value={form.descriptionEn}
                onChangeText={(v) => setField('descriptionEn', v.slice(0, 5000))}
                multiline
                style={{ minHeight: 100, paddingTop: space[3] }}
                helper={t('common.optional')}
              />
            </Stack>

            {bandError ? (
              <Surface padding={3} radiusKey="md">
                <Text variant="caption" tone="danger">
                  {bandError}
                </Text>
              </Surface>
            ) : null}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={{
          paddingHorizontal: space[5],
          paddingBottom: space[6],
          paddingTop: space[3],
        }}
      >
        <Button
          label={
            isEdit
              ? t('projects.role.modal.saveEdit')
              : t('projects.role.modal.saveCreate')
          }
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
    </GlassBackdrop>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text
      variant="caption"
      tone="tertiary"
      weight="600"
      style={{ letterSpacing: 0.6 }}
    >
      {label.toUpperCase()}
    </Text>
  );
}
