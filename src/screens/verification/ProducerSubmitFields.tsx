import { useTranslation } from 'react-i18next';

import { Input, Stack } from '@/src/design/components';
import { numericInput } from '@/src/lib/numeric-input';
import {
  producerSubmitFields,
  type ProducerSubmitDraft,
  type ProducerSubmitErrors,
} from '@/src/lib/producer-verification-submit';
import type { VerificationKind } from '@/src/shared/enums';

import { DocumentCapture } from './DocumentCapture';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// The fields one verification kind takes (round 4 set 2): a web link; or a
// document, with the tax registration number for TAX_ID and a second side
// for the ID cards. Each field shows its own problem under itself.
// =============================================================================

const NOTE_MAX = 500;
/** More than the nine digits of a tax ID, so a number that is too long shows and is named as such. */
const TAX_ID_INPUT_MAX = 12;

export type ProducerSubmitValues = Omit<ProducerSubmitDraft, 'kind'> & { note: string };

interface Props {
  kind: VerificationKind;
  values: ProducerSubmitValues;
  errors: ProducerSubmitErrors;
  disabled: boolean;
  onChange: <K extends keyof ProducerSubmitValues>(key: K, value: ProducerSubmitValues[K]) => void;
}

export function ProducerSubmitFields({ kind, values, errors, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const fields = producerSubmitFields(kind);
  const error = (key: keyof ProducerSubmitErrors) => {
    const message = errors[key];
    return message ? t(message) : undefined;
  };

  return (
    <Stack gap={4}>
      {fields.taxId ? (
        <Input
          label={t('verifyProducer.taxIdLabel')}
          value={values.taxIdNumber}
          // Digits only, in Western numerals whatever keyboard typed them.
          onChangeText={(v) => onChange('taxIdNumber', numericInput(v, TAX_ID_INPUT_MAX))}
          keyboardType={NUMBER_KEYBOARD}
          helper={t('verifyProducer.taxIdHelper')}
          error={error('taxId')}
          disabled={disabled}
        />
      ) : null}

      {fields.link ? (
        <Input
          label={t('verifyProducer.urlLabel')}
          placeholder={t(`verifyProducer.kinds.${kind}.placeholder`)}
          value={values.documentUrl}
          onChangeText={(v) => onChange('documentUrl', v)}
          autoCapitalize="none"
          keyboardType="url"
          helper={t('verifyProducer.urlHelper')}
          error={error('url')}
          disabled={disabled}
        />
      ) : fields.twoSided ? (
        // Both sides, as two separate photos.
        <>
          <DocumentCapture
            label={t('verifyIdentity.front')}
            hint={t('verifyIdentity.frontHint')}
            uri={values.frontUri}
            onPicked={(uri) => onChange('frontUri', uri)}
            disabled={disabled}
            error={error('front')}
          />
          <DocumentCapture
            label={t('verifyIdentity.back')}
            uri={values.backUri}
            onPicked={(uri) => onChange('backUri', uri)}
            disabled={disabled}
            error={error('back')}
          />
        </>
      ) : (
        // Licence, registry and tax scans are private documents, not links.
        <DocumentCapture
          label={t('verifyProducer.documentLabel')}
          hint={t('verifyProducer.documentHint')}
          uri={values.frontUri}
          onPicked={(uri) => onChange('frontUri', uri)}
          disabled={disabled}
          error={error('front')}
        />
      )}

      <Input
        label={t('verifyProducer.noteLabel')}
        placeholder={t('verifyProducer.notePlaceholder')}
        value={values.note}
        onChangeText={(v) => onChange('note', v.slice(0, NOTE_MAX))}
        helper={t('common.optional')}
        multiline
      />
    </Stack>
  );
}
