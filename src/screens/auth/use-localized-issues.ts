import { useTranslation } from 'react-i18next';

import type { FieldIssueKeys } from '@/src/lib/password-auth';

/** Copy keys per field (password-auth.ts) → the localized lines useFormErrors takes. */
export function useLocalizedIssues<F extends string>(issues: FieldIssueKeys<F>): Partial<Record<F, string>> {
  const { t } = useTranslation();
  const out: Partial<Record<F, string>> = {};
  for (const field of Object.keys(issues) as F[]) {
    const key = issues[field];
    if (key) out[field] = t(key);
  }
  return out;
}
