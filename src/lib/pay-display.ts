import { PayStatusValues, type PayStatus } from '../shared/enums';

import { AR_INTL_LOCALE } from './intl-locale';

// =============================================================================
// Pay display (production round 1, decision 6).
// -----------------------------------------------------------------------------
// New roles are PAID or UNPAID; legacy rows may still read DEFERRED / BARTER.
// One decision for every surface that labels a role's pay: an amount when a
// PAID role has one, otherwise the status label — never the raw 'PAID'
// literal, which is what a PAID role without an amount used to print.
// =============================================================================

export type PayDisplay =
  | { readonly kind: 'amount'; readonly amountEgp: number }
  | { readonly kind: 'status'; readonly status: PayStatus };

/** Anything that is not a known status reads as UNPAID — the safe default. */
function knownStatus(status: string): PayStatus {
  return (PayStatusValues as readonly string[]).includes(status)
    ? (status as PayStatus)
    : 'UNPAID';
}

export function payDisplayOf(payStatus: string, payAmountEgp: number | null): PayDisplay {
  const status = knownStatus(payStatus);
  if (status === 'PAID' && payAmountEgp !== null && payAmountEgp > 0) {
    return { kind: 'amount', amountEgp: payAmountEgp };
  }
  return { kind: 'status', status };
}

/** Whether the pay icon should read as paid (accent) or not (muted). */
export function isPaidStatus(payStatus: string): boolean {
  return payStatus === 'PAID';
}

/** "EGP 5,000" — Western digits in both locales (see intl-locale.ts). */
export function formatEgp(amount: number, lang: 'en' | 'ar'): string {
  return new Intl.NumberFormat(lang === 'ar' ? AR_INTL_LOCALE : 'en-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(amount);
}
