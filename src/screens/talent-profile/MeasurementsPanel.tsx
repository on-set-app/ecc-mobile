import { useTranslation } from 'react-i18next';

import { ListGroup } from '@/src/design/components';
import { measurementRows, type ProfileViewInput } from '@/src/lib/profile-view-model';

import { MeasurementCells } from './ProfileBlocks';
import { measurementTitle, measurementValue } from './profile-words';

// =============================================================================
// MeasurementsPanel — the "Measurements" panel of the Commercial and
// Modeling tabs: the filled measurements, three cells across.
// =============================================================================

export function MeasurementsPanel({ input }: { readonly input: ProfileViewInput }) {
  const { t } = useTranslation();
  return (
    <ListGroup title={t('profile.sections.measurements')}>
      <MeasurementCells
        key="cells"
        cells={measurementRows(input).map((row) => ({
          key: row.key,
          label: measurementTitle(t, row),
          value: measurementValue(t, row),
        }))}
      />
    </ListGroup>
  );
}
