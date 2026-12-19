import { BlockPreview, type BlockPreviewBooking } from '../shared/dto/block';
import { isolate } from './bidi';
import { formatDateRange, type DateLang } from './date-format';

// =============================================================================
// Block preview — what blocking a producer would cancel (simplification
// step 2: blocking after a booking).
// -----------------------------------------------------------------------------
// GET /v1/talents/me/block-preview?producerId= lists the talent's accepted
// bookings with this producer whose shoot has not ended: those are the ones
// a block cancels. Bookings whose shoot is over stay as they are, read only.
//
// The block sheet's "What happens" list swaps its bookings line for:
//   - loading → a neutral "checking" line (never the stale or wrong answer);
//   - failed  → the general warning ("Any upcoming booking … cancelled"),
//               except a 404 (an older backend): "past bookings stay";
//   - none    → past bookings stay as they are, read only;
//   - one     → the booking named: role, project and shoot days;
//   - several → "Your N bookings with them will be cancelled:" + one line each.
// =============================================================================

export const BlockPreviewStatuses = {
  Loading: 'loading',
  Failed: 'failed',
  Ready: 'ready',
} as const;

export type BlockPreviewState =
  | { readonly status: typeof BlockPreviewStatuses.Loading }
  | { readonly status: typeof BlockPreviewStatuses.Failed }
  | { readonly status: typeof BlockPreviewStatuses.Ready; readonly bookings: readonly BlockPreviewBooking[] };

export const BLOCK_PREVIEW_LOADING: BlockPreviewState = { status: BlockPreviewStatuses.Loading };
export const BLOCK_PREVIEW_FAILED: BlockPreviewState = { status: BlockPreviewStatuses.Failed };

/**
 * Reads the preview answer. Anything that does not parse, or answers for a
 * different producer, reads as failed: the sheet then gives the general
 * warning rather than promising nothing will be cancelled.
 */
export function readBlockPreview(payload: unknown, producerId: string): BlockPreviewState {
  const parsed = BlockPreview.safeParse(payload);
  if (!parsed.success || parsed.data.producerId !== producerId) return BLOCK_PREVIEW_FAILED;
  return { status: BlockPreviewStatuses.Ready, bookings: parsed.data.cancelsBookings };
}

const NOT_FOUND_STATUS = 404;

/**
 * A failed preview. A 404 is an older backend without the endpoint: it does
 * not cancel bookings on a block either, so the sheet keeps the "past
 * bookings stay" line. Any other failure gives the general warning. Read
 * structurally (not `instanceof ApiError`) so this stays testable.
 */
export function readBlockPreviewError(err: unknown): BlockPreviewState {
  const status = typeof err === 'object' && err !== null ? (err as { status?: unknown }).status : undefined;
  return status === NOT_FOUND_STATUS ? { status: BlockPreviewStatuses.Ready, bookings: [] } : BLOCK_PREVIEW_FAILED;
}

export const BLOCK_PREVIEW_COPY_KEYS = {
  checking: 'block.sheet.happens.checkingBookings',
  unknown: 'block.sheet.happens.cancelsUnknown',
  none: 'block.sheet.happens.bookingsStay',
  one: 'block.sheet.happens.cancelsOne',
  oneNoDate: 'block.sheet.happens.cancelsOneNoDate',
  many: 'block.sheet.happens.cancelsMany',
  item: 'block.sheet.happens.cancelsItem',
  itemNoDate: 'block.sheet.happens.cancelsItemNoDate',
} as const;

/** One bullet of the "What happens" list: an i18n key and its values. */
export interface BlockPreviewLine {
  readonly key: string;
  readonly options?: Readonly<Record<string, string | number>>;
  /** One booking under the "Your N bookings …" line: drawn indented. */
  readonly nested?: boolean;
}

function bookingValues(booking: BlockPreviewBooking, lang: DateLang, now: Date) {
  const role = isolate(booking.roleTitle.trim());
  const project = isolate(booking.projectTitle.trim());
  const date = booking.shootStart ? formatDateRange(booking.shootStart, booking.shootEnd, lang, now) : null;
  return { role, project, date };
}

function bookingLine(
  booking: BlockPreviewBooking,
  lang: DateLang,
  now: Date,
  keys: { readonly dated: string; readonly undated: string },
): BlockPreviewLine {
  const { role, project, date } = bookingValues(booking, lang, now);
  return date
    ? { key: keys.dated, options: { role, project, date } }
    : { key: keys.undated, options: { role, project } };
}

/** The bullets that stand where "bookings stay" used to, for this preview state. */
export function blockPreviewLines(
  state: BlockPreviewState,
  lang: DateLang,
  now: Date = new Date(),
): BlockPreviewLine[] {
  if (state.status === BlockPreviewStatuses.Loading) return [{ key: BLOCK_PREVIEW_COPY_KEYS.checking }];
  if (state.status === BlockPreviewStatuses.Failed) return [{ key: BLOCK_PREVIEW_COPY_KEYS.unknown }];
  const { bookings } = state;
  if (bookings.length === 0) return [{ key: BLOCK_PREVIEW_COPY_KEYS.none }];
  if (bookings.length === 1) {
    return [
      bookingLine(bookings[0], lang, now, {
        dated: BLOCK_PREVIEW_COPY_KEYS.one,
        undated: BLOCK_PREVIEW_COPY_KEYS.oneNoDate,
      }),
    ];
  }
  return [
    { key: BLOCK_PREVIEW_COPY_KEYS.many, options: { count: bookings.length } },
    ...bookings.map((booking) => ({
      ...bookingLine(booking, lang, now, {
        dated: BLOCK_PREVIEW_COPY_KEYS.item,
        undated: BLOCK_PREVIEW_COPY_KEYS.itemNoDate,
      }),
      nested: true,
    })),
  ];
}
