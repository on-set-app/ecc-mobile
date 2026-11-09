import { TALENT_SEARCH_QUERY_MAX } from '../shared/dto/talent';

/**
 * What the Talent tab sends as `q`: trimmed, inner runs of spaces collapsed,
 * cut to the API's limit; undefined when nothing is left.
 */
export function talentNameQuery(text: string): string | undefined {
  const clean = text.trim().replace(/\s+/g, ' ').slice(0, TALENT_SEARCH_QUERY_MAX).trim();
  return clean.length > 0 ? clean : undefined;
}
