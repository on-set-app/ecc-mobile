// =============================================================================
// zod-i18n
// -----------------------------------------------------------------------------
// Maps Zod ZodIssue objects to user-facing translated strings. The DTO schemas
// in src/shared/dto/ are mirrored from the backend and MUST stay
// transport-stable (raw English defaults are fine on the wire). We translate
// at the toast call site instead.
//
// Resolution order, per issue:
//   1. Field-specific override:    validation.{path[0]}.{problem}
//      e.g. "validation.description.tooShort"
//   2. Generic per-code fallback:  validation.generic.{problem}
//      e.g. "validation.generic.tooShort"  (interpolated with {{min}}/{{max}})
//   3. Raw issue.message (last resort — better than throwing)
//
// `problem` is a stable mnemonic derived from issue.code + the issue's `type`
// (string vs array vs number) so a single key like "tooShort" disambiguates
// from "tooFew" or "tooLow".
//
// Custom `.refine()` messages from the DTO carry English tokens (e.g.
// "ageMax must be on or after ageMin"). We sniff those for known patterns and
// rewrite them; unrecognized refines fall through unchanged.
// =============================================================================
import type { TFunction } from 'i18next';
import type { ZodIssue } from 'zod';

// Zod 4 issue shape (incremental fields not surfaced on the base type union).
// Code list: 'too_small' | 'too_big' | 'invalid_format' | 'invalid_type' |
//            'invalid_value' | 'custom' | 'not_multiple_of' |
//            'unrecognized_keys' | ...
// Discriminators we care about:
//   too_small / too_big — `origin: 'string' | 'array' | 'number' | ...`
//                         + `minimum` / `maximum`
//   invalid_format       — `format: 'url' | 'email' | 'regex' | 'datetime' | ...`
type ZodIssueWithExtras = ZodIssue & {
  origin?: 'string' | 'array' | 'number' | 'set' | 'date' | 'bigint';
  minimum?: number;
  maximum?: number;
  format?: 'url' | 'email' | 'regex' | 'datetime' | 'iso_datetime' | string;
};

function problemKey(issue: ZodIssueWithExtras): string | null {
  const { code } = issue;
  if (code === 'too_small') {
    const o = issue.origin;
    if (o === 'array' || o === 'set') return 'tooFew';
    if (o === 'number' || o === 'bigint') return 'tooLow';
    return 'tooShort';
  }
  if (code === 'too_big') {
    const o = issue.origin;
    if (o === 'array' || o === 'set') return 'tooMany';
    if (o === 'number' || o === 'bigint') return 'tooHigh';
    return 'tooLong';
  }
  if (code === 'invalid_format') {
    const f = issue.format;
    if (f === 'url') return 'invalidUrl';
    if (f === 'email') return 'invalidEmail';
    if (f === 'regex') return 'invalidFormat';
    if (f === 'datetime' || f === 'iso_datetime') return 'invalidDate';
    return 'invalidFormat';
  }
  if (code === 'invalid_type') return 'required';
  // Zod 4 reports an enum/literal mismatch as `invalid_value`, with a raw
  // message that spells out every allowed value ("Invalid option: expected
  // one of \"FILM\"|\"TV\"|…"). Never show that to a user.
  if (code === 'invalid_value') return 'invalidChoice';
  return null;
}

function rewriteCustomMessage(
  message: string,
  t: TFunction,
  field: string,
): string | null {
  // Map known refine() messages to translated keys. Each test is a stable
  // substring guaranteed by the DTO. Add new entries when DTO refines grow.
  if (message.endsWith('cannot be in the past')) {
    // The project DTO's schedule refine ("shootStart cannot be in the past")
    // and the same text from the server, which echoes it. Field-specific
    // copy first, then a generic line; never the raw field name.
    return t(`validation.${field}.notPast`, {
      defaultValue: t('validation.generic.notPast', { defaultValue: message }),
    });
  }
  if (message.includes('shootEnd') && message.includes('shootStart')) {
    return t('validation.shootEnd.afterStart', { defaultValue: message });
  }
  if (message.includes('ageMax') && message.includes('ageMin')) {
    return t('validation.ageMax.afterMin', { defaultValue: message });
  }
  // Production round 2 (decision 14): the role look ranges, same sentence.
  if (message.includes('heightMaxCm') && message.includes('heightMinCm')) {
    return t('validation.heightMaxCm.afterMin', { defaultValue: message });
  }
  if (message.includes('weightMaxKg') && message.includes('weightMinKg')) {
    return t('validation.weightMaxKg.afterMin', { defaultValue: message });
  }
  if (message.includes('payAmountEgp') && message.includes('PAID')) {
    return t('validation.payAmount.notPaid', { defaultValue: message });
  }
  if (message.includes('payAmountEgp') && message.includes('cleared')) {
    return t('validation.payAmount.notPaid', { defaultValue: message });
  }
  if (message.includes('foundedYear') && message.includes('future')) {
    return t('validation.foundedYear.notFuture', { defaultValue: message });
  }
  return null;
}

/**
 * The same refine sentences arrive as a bare error message too: a 409 from
 * PATCH /roles/:id checks a patch against the stored row and words it like
 * the DTO refine ("heightMaxCm must be on or after heightMinCm"). Null when
 * the sentence is not one we know.
 */
export function localizeRefineMessage(message: string, t: TFunction): string | null {
  return rewriteCustomMessage(message, t, '');
}

export function formatZodIssue(issue: ZodIssue, t: TFunction): string {
  const x = issue as ZodIssueWithExtras;
  const field = String(x.path[0] ?? '');

  if (x.code === 'custom' && x.message) {
    const rewritten = rewriteCustomMessage(x.message, t, field);
    return rewritten ?? x.message;
  }

  const prob = problemKey(x);
  if (!prob) return x.message;

  const params: Record<string, unknown> = {
    min: x.minimum,
    max: x.maximum,
    field,
  };

  // Try field-specific first, then generic, then raw message.
  const fieldKey = `validation.${field}.${prob}`;
  const genericKey = `validation.generic.${prob}`;

  return t(fieldKey, {
    ...params,
    defaultValue: t(genericKey, {
      ...params,
      defaultValue: x.message,
    }),
  });
}

export function formatZodIssues(issues: ZodIssue[], t: TFunction): string[] {
  // De-duplicate identical messages so the toast doesn't show 4 copies of
  // the same constraint when a multi-field schema fails on the same rule.
  const seen = new Set<string>();
  const out: string[] = [];
  for (const issue of issues) {
    const msg = formatZodIssue(issue, t);
    if (seen.has(msg)) continue;
    seen.add(msg);
    out.push(msg);
  }
  return out;
}
