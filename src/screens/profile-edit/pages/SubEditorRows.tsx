import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import {
  offeredPageEditors,
  type ProfileEditPageKey,
  type ProfileEditServer,
  type ProfileSubEditorKey,
} from '@/src/lib/profile-edit-pages';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// The older editors an Edit profile page opens (work types, playing age,
// training, …), as rows at the top of the page. Each is its own page with
// its own Save; what is typed on this page stays while it is open.
// =============================================================================

/** A short value for an editor's row ("22–30", "3"), or nothing. */
function editorValue(key: ProfileSubEditorKey, profile: TalentPublicView): string | undefined {
  const count = (list: readonly unknown[] | null | undefined) =>
    list && list.length > 0 ? String(list.length) : undefined;
  switch (key) {
    case 'playingAge':
      return profile.playingAgeMin != null && profile.playingAgeMax != null
        ? `${profile.playingAgeMin}–${profile.playingAgeMax}`
        : undefined;
    case 'workTypes':
      return count(profile.categories);
    case 'training':
      return count(profile.training);
    case 'recentBrands':
      return count(profile.recentBrands);
    case 'notOpenTo':
      return count(profile.notOpenTo);
    case 'specialties':
      return count(profile.specializations);
    default:
      return undefined;
  }
}

export function SubEditorRows({
  page,
  profile,
  server,
}: {
  readonly page: ProfileEditPageKey;
  readonly profile: TalentPublicView;
  readonly server: ProfileEditServer;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const editors = offeredPageEditors(page, server);
  if (editors.length === 0) return null;
  return (
    <ListGroup>
      {editors.map((editor) => (
        <ListRow
          key={editor.key}
          title={t(editor.titleKey)}
          value={editorValue(editor.key, profile)}
          onPress={() => router.push(editor.route as never)}
        />
      ))}
    </ListGroup>
  );
}
