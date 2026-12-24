import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type HostInstance } from 'react-native';

import {
  DisclosureChevron,
  FormSheet,
  ListGroup,
  ListRow,
  TickMark,
} from '@/src/design/components';
import { Trigger } from '@/src/design/components/DateField';
import {
  accountTypeChoiceNeeded,
  accountTypeLabel,
  activeAccountTypes,
  producerGroupCopyKey,
} from '@/src/lib/producer-account-types';
import type { ProducerAccountGroup } from '@/src/shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '@/src/shared/taxonomy/producer-account-types';

// =============================================================================
// The producer setup's "Account type" field (the design's producerSetup
// first field, and companySetup's Company type). A field like the others;
// a tap opens a sheet with the four groups — Production company, Brand,
// Agency, Independent professional — each with its line. A group with
// several types (set 3) lists them under its name instead, so one tap picks
// both. A group with one type implies it. The field shows the pick.
// =============================================================================

export function AccountTypeField({
  taxonomy,
  groups,
  lang,
  group,
  accountTypeKey,
  onPick,
  error,
  fieldRef,
  disabled,
}: {
  taxonomy: ProducerAccountTypeTaxonomyView;
  groups: readonly ProducerAccountGroup[];
  lang: 'en' | 'ar';
  group: ProducerAccountGroup | null;
  accountTypeKey: string | null;
  onPick: (group: ProducerAccountGroup, typeKey: string | null) => void;
  error?: string;
  fieldRef?: (node: HostInstance | null) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = t('setup.producer.accountType');

  const typeLabel = group ? accountTypeLabel(taxonomy, accountTypeKey, lang) : null;
  const value = group
    ? typeLabel && activeAccountTypes(taxonomy, group).length > 1
      ? typeLabel
      : t(`${producerGroupCopyKey(group)}.title`)
    : '';

  const choices = groups.filter((g) => accountTypeChoiceNeeded(taxonomy, g));
  const singles = groups.filter((g) => !choices.includes(g));

  const pick = (next: ProducerAccountGroup, typeKey: string | null) => {
    onPick(next, typeKey);
    setOpen(false);
  };

  return (
    <View ref={fieldRef} collapsable={false}>
      <Trigger
        label={label}
        placeholder={t('setup.producer.accountTypePlaceholder')}
        value={value}
        onPress={() => setOpen(true)}
        error={error}
        disabled={disabled}
        glyph={<DisclosureChevron />}
        // The end-to-end flows find the field by this id: its label reads the
        // same as the control (e2e/README.md).
        testID="setup-account-type"
      />
      <FormSheet visible={open} title={label} onCancel={() => setOpen(false)}>
        {/* The groups with one type (today, all four) as one list. */}
        {singles.length > 0 ? (
          <ListGroup>
            {singles.map((g) => {
              const selected = group === g;
              return (
                <ListRow
                  key={g}
                  title={t(`${producerGroupCopyKey(g)}.title`)}
                  subtitle={t(`${producerGroupCopyKey(g)}.subtitle`)}
                  selected={selected}
                  chevron={false}
                  trailing={selected ? <TickMark checked trigger={1} /> : undefined}
                  onPress={() => pick(g, null)}
                />
              );
            })}
          </ListGroup>
        ) : null}
        {/* A group with several types: its types, under its name. */}
        {choices.map((g) => (
          <ListGroup key={g} header={t(`${producerGroupCopyKey(g)}.title`)}>
            {activeAccountTypes(taxonomy, g).map((type) => {
              const selected = group === g && accountTypeKey === type.key;
              return (
                <ListRow
                  key={type.key}
                  title={type.label[lang]}
                  selected={selected}
                  chevron={false}
                  trailing={selected ? <TickMark checked trigger={1} /> : undefined}
                  onPress={() => pick(g, type.key)}
                />
              );
            })}
          </ListGroup>
        ))}
      </FormSheet>
    </View>
  );
}
