// =============================================================================
// intl-locale — one digit policy for the whole app.
// -----------------------------------------------------------------------------
// `Intl` renders Arabic-Indic digits (٠١٢…) for `ar-EG` but Western digits for
// everything else, so a screen that formats a date with `ar-EG` and an amount
// with `en-EG` shows two numbering systems side by side ("١٥ يوليو ٢٠٢٦" next
// to "EGP 37,500"). Worse, `{{count}}` interpolations never go through Intl at
// all, so counts are always Western.
//
// The policy is Western digits in both languages. It is the only one reachable
// without routing every interpolated number through a formatter, and it
// matches how prices, phone numbers and dates are written in Egypt day to day.
// The `-u-nu-latn` Unicode extension keeps the Arabic month and day names
// while swapping the numbering system.
//
// Use this for every Arabic `Intl` / `toLocale*` call. Never pass a bare
// 'ar-EG'.
// =============================================================================

/** Arabic locale tag with Latin digits — the Arabic half of the digit policy. */
export const AR_INTL_LOCALE = 'ar-EG-u-nu-latn';
