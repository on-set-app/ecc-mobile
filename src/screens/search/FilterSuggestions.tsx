import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import type { Suggestion } from '@/src/lib/search-suggestions';

// =============================================================================
// FilterSuggestions: under a search field, the filters the typed words could
// mean (src/lib/search-suggestions.ts), one row each: the value, and what
// kind of filter it is (with the smaller place it was found by, for a
// city). A tap applies it as a chip; the caller clears the text, and the
// list's keyboardShouldPersistTaps keeps the keyboard up.
// =============================================================================

export function FilterSuggestions({
  suggestions,
  lang,
  onPick,
}: {
  suggestions: readonly Suggestion[];
  lang: 'en' | 'ar';
  onPick: (suggestion: Suggestion) => void;
}) {
  const { t } = useTranslation();
  if (suggestions.length === 0) return null;
  return (
    <ListGroup>
      {suggestions.map((suggestion) => {
        const kind = t(`search.suggest.kinds.${suggestion.kind}`);
        const label = suggestion.label[lang];
        return (
          <ListRow
            key={`${suggestion.kind}:${suggestion.value}`}
            title={label}
            subtitle={suggestion.via ? t('search.suggest.via', { kind, place: suggestion.via[lang] }) : kind}
            icon="plus"
            chevron={false}
            onPress={() => onPick(suggestion)}
            accessibilityLabel={t('search.suggest.addA11y', { label, kind })}
          />
        );
      })}
    </ListGroup>
  );
}
