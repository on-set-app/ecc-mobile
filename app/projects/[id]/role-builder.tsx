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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Input,
  Segment,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getProject } from '@/src/lib/project-client';
import { addRole, updateRole } from '@/src/lib/role-client';
import { withProducerRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  RoleSkillPicker,
  type RoleSkillSlot,
} from '@/src/screens/projects/RoleSkillPicker';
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
import { skillLabel } from '@/src/shared/taxonomy/skills';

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
  title: string;
  headcount: string; // string in form, parsed to number on submit
  gender: Gender | null;
  ageMin: string;
  ageMax: string;
  category: TalentCategory | null;
  requiredSkills: string[];
  preferredSkills: string[];
  // ON-SET Phase 9. Null means the producer did not say — which is what
  // every role written before the composer holds, and is not the same as
  // ADULT. KID is not selectable here; see the radio below.
  ageGroup: 'ADULT' | null;
  dialects: Set<Dialect>;
  payStatus: PayStatus;
  payAmountEgp: string;
  description: string;
}

// Factory — never share mutable references (Set, []) across mounts. A const
// at module scope would be reused as the same reference across every
// useState(initial) call, leaking mutations between concurrent role-builder
// screens or between mount/unmount/remount cycles.
const makeInitialForm = (): FormState => ({
  title: '',
  headcount: '1',
  gender: null,
  ageMin: '',
  ageMax: '',
  category: null,
  requiredSkills: [],
  preferredSkills: [],
  ageGroup: null,
  dialects: new Set(),
  payStatus: 'PAID',
  payAmountEgp: '',
  description: '',
});

function roleViewToForm(role: RoleView): FormState {
  return {
    title: role.title,
    headcount: String(role.headcount),
    gender: role.gender,
    ageMin: role.ageMin !== null ? String(role.ageMin) : '',
    ageMax: role.ageMax !== null ? String(role.ageMax) : '',
    category: role.category,
    requiredSkills: [...role.requiredSkills],
    preferredSkills: [...role.preferredSkills],
    // KID rows exist in the database but cannot be edited back through this
    // form, so a KID role seeds as "not said" rather than silently becoming
    // ADULT on the next save. Nothing publishes KID today.
    ageGroup: role.ageGroup === 'ADULT' ? 'ADULT' : null,
    dialects: new Set(role.dialects),
    payStatus: role.payStatus,
    payAmountEgp: role.payAmountEgp !== null ? String(role.payAmountEgp) : '',
    description: role.description,
  };
}

type FieldErrors = Partial<Record<keyof FormState | 'general', string>>;

/**
 * Statuses whose roles the server still lets a producer touch. PUBLISHED is
 * in the list on purpose (decision G: adding a role to a live call does not
 * send it back to review); PENDING_REVIEW and CLOSED are not.
 */
const ROLE_EDITABLE_STATUSES: readonly string[] = ['DRAFT', 'REJECTED', 'PUBLISHED'];

function RoleBuilderScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();
  const router = useRouter();
  const { id, roleId } = useLocalSearchParams<{ id: string; roleId?: string }>();
  const isEdit = Boolean(roleId);

  const [form, setForm] = useState<FormState>(makeInitialForm);
  // P-44: the role builder opened a blank "NEW ROLE" form for a project
  // sitting in moderation, where the server refuses every write. The check
  // needs the project, so the screen loads it in both modes now, not only
  // when editing an existing role.
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const seededRef = useRef(false);
  const toast = useToast();

  // Load existing role on edit mode (find within the project's roles array).
  const seedFromServer = useCallback(async () => {
    if (!id || seededRef.current) return;
    try {
      const project = await getProject(id);
      // P-44 / decision G: roles can be added to a live call and edited on a
      // draft, but a project in moderation is frozen — an admin is reading
      // exactly these rows. Say so and leave, rather than let the producer
      // fill a form the server will refuse.
      if (!ROLE_EDITABLE_STATUSES.includes(project.status)) {
        toast.showError(t('projects.role.errors.frozen'), { id: 'role-frozen' });
        safeBack(router, `/projects/${id}`);
        return;
      }
      if (isEdit && roleId) {
        const role = project.roles.find((r) => r.id === roleId);
        if (!role) {
          toast.showError(t('projects.role.errors.notFound'), { id: 'role-not-found' });
          setLoading(false);
          return;
        }
        setForm(roleViewToForm(role));
      }
      seededRef.current = true;
    } catch (err) {
      toast.showError(
        err instanceof ApiError ? err.message : t('projects.role.errors.generic'),
        { id: 'role-load' },
      );
    } finally {
      setLoading(false);
    }
  }, [id, roleId, isEdit, router, t, toast]);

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

  // The picker is a modal over one slot at a time; null means closed.
  const [openSlot, setOpenSlot] = useState<RoleSkillSlot | null>(null);

  const commitSkills = useCallback(
    (slot: RoleSkillSlot, next: readonly string[]) => {
      setForm((prev) =>
        slot === 'required'
          ? { ...prev, requiredSkills: [...next] }
          : { ...prev, preferredSkills: [...next] },
      );
      setOpenSlot(null);
    },
    [],
  );

  const removeSkill = useCallback((slot: RoleSkillSlot, skill: string) => {
    setForm((prev) =>
      slot === 'required'
        ? { ...prev, requiredSkills: prev.requiredSkills.filter((s) => s !== skill) }
        : { ...prev, preferredSkills: prev.preferredSkills.filter((s) => s !== skill) },
    );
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
    if (form.title.trim().length < 2 || form.title.trim().length > 120) {
      errors.title = t('projects.role.errors.title');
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
    if (form.description.trim().length < 10 || form.description.trim().length > 5000) {
      errors.description = t('projects.role.errors.description');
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
      title: form.title.trim(),
      headcount,
      gender: form.gender ?? undefined,
      ageMin,
      ageMax,
      // safe — guarded above
      category: form.category as TalentCategory,
      requiredSkills: form.requiredSkills,
      preferredSkills: form.preferredSkills,
      // Only ever SENT as ADULT. A null here means "the producer did not
      // say", and patching that null would clear whatever the row holds —
      // including the KID value this form cannot show. Omitting leaves it
      // alone, which is the honest behaviour for a field the UI can't edit.
      ageGroup: form.ageGroup === 'ADULT' ? 'ADULT' : undefined,
      dialects: Array.from(form.dialects),
      payStatus: form.payStatus,
      payAmountEgp: form.payStatus === 'PAID' ? (payAmountEgp ?? undefined) : undefined,
      description: form.description.trim(),
    };
    return { ok: true, patch };
  };

  const onSubmit = async () => {
    if (!id) return;
    setFieldErrors({});

    const built = buildPatch();
    if (!built.ok) {
      setFieldErrors(built.errors);
      // Q2.11 (P-20): this used to fan every Zod issue out into its own
      // toast as well. An empty save produced four of them, stacked over
      // the form and covering the Save button, and they stayed there after
      // the fields were fixed because a toast has no idea the form changed.
      // The inline errors already say both where and what, and they clear
      // on edit; one summary line says how many are left to look for.
      const count = Object.values(built.errors).filter(Boolean).length;
      toast.showError(t('projects.role.errors.fixFields', { count }), {
        id: 'role-builder-validation',
      });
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
        });
        await updateRole(roleId, updatePatch);
      } else {
        const createPatch = AddRoleInput.parse(built.patch);
        await addRole(id, createPatch);
      }
      safeBack(router, '/(tabs)/projects');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          // Cross-state invariant — persistent toast so the producer reads
          // the conflict before it disappears.
          toast.showServerError(
            t('projects.role.errors.crossState', { detail: err.message }),
          );
        } else if (err.status === 400) {
          // Server-side Zod echo — also persistent (saving failed).
          toast.showServerError(err.message);
        } else if (err.status === 404) {
          toast.showError(t('projects.role.errors.notFound'), { id: 'role-not-found' });
        } else {
          toast.showServerError(err.message);
        }
      } else {
        toast.showError(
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
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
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
        {/* Cancel (not back) — abandons the role form, so the visible label
            and the a11y label both say Cancel. */}
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/projects')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        >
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
                label={t('projects.role.titleLabel')}
                placeholder={t('projects.role.titlePlaceholder')}
                value={form.title}
                onChangeText={(v) => setField('title', v)}
                maxLength={120}
                error={fieldErrors.title}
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

              {/* Adult / Kid. KID exists in the schema and is refused at
                  every input boundary until kid accounts ship — a casting
                  call for minors that nothing downstream is built to protect
                  is worse than none, so the option is visible and locked
                  rather than hidden and forgotten. */}
              <Stack gap={2}>
                <Text variant="label" tone="secondary">
                  {t('projects.role.ageGroupLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  <Chip
                    label={t('projects.role.ageGroupOptions.ADULT')}
                    selected={form.ageGroup === 'ADULT'}
                    onPress={() => setField('ageGroup', 'ADULT')}
                  />
                  <Chip
                    label={t('projects.role.ageGroupOptions.KID')}
                    selected={false}
                    disabled
                  />
                </View>
                <Text variant="caption" tone="tertiary">
                  {t('projects.role.ageGroupKidHelper')}
                </Text>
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
              <SkillSlotField
                label={t('projects.role.skills.requiredLabel')}
                helper={t('projects.role.skills.requiredHelper')}
                skills={form.requiredSkills}
                lang={lang}
                onEdit={() => setOpenSlot('required')}
                onRemove={(s) => removeSkill('required', s)}
                editLabel={t('projects.role.skills.choose')}
                emptyLabel={t('projects.role.skills.none')}
              />

              <SkillSlotField
                label={t('projects.role.skills.preferredLabel')}
                helper={t('projects.role.skills.preferredHelper')}
                skills={form.preferredSkills}
                lang={lang}
                onEdit={() => setOpenSlot('preferred')}
                onRemove={(s) => removeSkill('preferred', s)}
                editLabel={t('projects.role.skills.choose')}
                emptyLabel={t('projects.role.skills.none')}
              />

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
                  prefix={t('common.currencyEgp')}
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
                label={t('projects.role.descriptionLabel')}
                placeholder={t('projects.role.descriptionPlaceholder')}
                value={form.description}
                onChangeText={(v) => setField('description', v.slice(0, 5000))}
                multiline
                style={{ minHeight: 100, paddingTop: space[3] }}
                error={fieldErrors.description}
              />
            </Stack>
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
      </SafeAreaView>

      {/* Keyed on the slot so reopening always stages from the committed
          list — a Modal that keeps its state would hand the producer back
          the draft they just cancelled. */}
      {openSlot ? (
        <RoleSkillPicker
          key={openSlot}
          visible
          slot={openSlot}
          value={openSlot === 'required' ? form.requiredSkills : form.preferredSkills}
          otherList={openSlot === 'required' ? form.preferredSkills : form.requiredSkills}
          onClose={() => setOpenSlot(null)}
          onDone={(next) => commitSkills(openSlot, next)}
        />
      ) : null}
    </View>
  );
}

// =============================================================================
// One skill slot: the chips already chosen (each removable in place) plus the
// button that opens the picker. Values a producer typed as free text before
// the composer existed render here through skillLabel's fallback — they are
// removable but not re-addable, which is the only way to keep them from
// vanishing on the first edit of an old role.
// =============================================================================
function SkillSlotField({
  label,
  helper,
  skills,
  lang,
  editLabel,
  emptyLabel,
  onEdit,
  onRemove,
}: {
  label: string;
  helper: string;
  skills: readonly string[];
  lang: 'ar' | 'en';
  editLabel: string;
  emptyLabel: string;
  onEdit: () => void;
  onRemove: (skill: string) => void;
}) {
  return (
    <Stack gap={2}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      {skills.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {skills.map((s) => (
            <Pressable key={s} onPress={() => onRemove(s)} hitSlop={4}>
              <Chip label={`${skillLabel(s, lang)}  ✕`} selected size="sm" />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text variant="caption" tone="tertiary">
          {emptyLabel}
        </Text>
      )}
      <View style={{ alignSelf: 'flex-start' }}>
        <Button label={editLabel} variant="secondary" size="md" onPress={onEdit} />
      </View>
      <Text variant="caption" tone="tertiary">
        {helper}
      </Text>
    </Stack>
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

export default withProducerRoute(RoleBuilderScreen);
