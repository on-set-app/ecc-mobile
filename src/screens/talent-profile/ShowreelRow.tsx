import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import type { MediaAssetView } from '@/src/shared/dto/media';

import { formatDuration, PlayGlyph } from './MediaGallery';

// =============================================================================
// ShowreelRow — the profile's designated showreel as one list row with a
// play mark (ON-SET Phase 4 §1.3). Tapping opens the shared MediaViewerModal
// at that asset, so playback happens "inside the profile" like any gallery
// video. The duration is the row's trailing value.
// =============================================================================

interface Props {
  readonly asset: MediaAssetView;
  readonly onOpen: () => void;
}

export function ShowreelRow({ asset, onOpen }: Props) {
  const { t } = useTranslation();

  return (
    <ListGroup>
      <ListRow
        leading={<PlayGlyph size={32} />}
        title={t('profile.showreel.label')}
        value={asset.durationMs !== null ? formatDuration(asset.durationMs) : undefined}
        onPress={onOpen}
      />
    </ListGroup>
  );
}
