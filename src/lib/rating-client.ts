import type {
  BookingRatingsView,
  CreateRatingInput,
  RatingView,
} from '../shared/dto/rating';
import { apiRequest } from './api';

// =============================================================================
// Rating client SDK (Sprint 10 — marketplace trust).
// -----------------------------------------------------------------------------
// Mirrors booking-client.ts; both TALENT and PRODUCER rate through the same
// /v1/bookings/:bookingId path tree. Errors map to ApiError.code:
//   REVIEW_NOT_ELIGIBLE   (403) — booking not COMPLETED, or caller isn't a
//                                  participant of this booking
//   REVIEW_ALREADY_EXISTS (409) — caller already rated this booking
// Reads are double-blind: BookingRatingsView.counterparty stays null until
// the caller submits their own rating.
// =============================================================================

export const RATING_ERROR_CODES = {
  NOT_ELIGIBLE: 'REVIEW_NOT_ELIGIBLE',
  ALREADY_EXISTS: 'REVIEW_ALREADY_EXISTS',
} as const satisfies Record<string, string>;

export function submitRating(
  bookingId: string,
  input: CreateRatingInput,
): Promise<RatingView> {
  return apiRequest<RatingView>(
    `/bookings/${encodeURIComponent(bookingId)}/rating`,
    { method: 'POST', body: input },
  );
}

export function getBookingRatings(
  bookingId: string,
): Promise<BookingRatingsView> {
  return apiRequest<BookingRatingsView>(
    `/bookings/${encodeURIComponent(bookingId)}/ratings`,
    { method: 'GET' },
  );
}
