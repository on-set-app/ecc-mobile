import type {
  BookingListResult,
  BookingView,
  CancelBookingInput,
  CompleteBookingInput,
  CreatePaidAttestationInput,
  DeclineBookingInput,
  IssueBookingInput,
  ListBookingsForProducerQuery,
  ListBookingsForTalentQuery,
  UpdateShootPlanInput,
} from '../shared/dto/booking';
import { apiRequest } from './api';
import { thenBadgesChanged } from './badge-events';

// =============================================================================
// Booking client SDK (Sprint 5).
// -----------------------------------------------------------------------------
// Mirrors application-client.ts; producer + talent surfaces share the
// /v1/bookings + /v1/applications/:id/book path tree. Errors map to
// ApiError.code:
//   BOOKING_NOT_ALLOWED          (403) — source app not SHORTLISTED, role closed,
//                                         project not PUBLISHED
//   BOOKING_INVALID_TRANSITION   (409) — verb illegal for current booking state
//   BOOKING_ACTIVE_CONFLICT      (409) — issue attempted while another booking
//                                         is already ISSUED/ACCEPTED
//   NOT_FOUND                    (404) — actor doesn't own the booking/application
// =============================================================================

// ---------------------------------------------------------------------------
// Producer surface
// ---------------------------------------------------------------------------

export function issueBooking(
  applicationId: string,
  input: IssueBookingInput = {},
): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/applications/${encodeURIComponent(applicationId)}/book`,
    { method: 'POST', body: input },
  );
}

export function listProducerBookings(
  query: ListBookingsForProducerQuery = { limit: 20 },
): Promise<BookingListResult> {
  const search = new URLSearchParams();
  if (query.folder) search.set('folder', query.folder);
  if (query.projectId) search.set('projectId', query.projectId);
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit));
  return apiRequest<BookingListResult>(`/bookings?${search.toString()}`, {
    method: 'GET',
  });
}

export function getProducerBooking(bookingId: string): Promise<BookingView> {
  return apiRequest<BookingView>(`/bookings/${encodeURIComponent(bookingId)}`, {
    method: 'GET',
  });
}

export function cancelBooking(
  bookingId: string,
  input: CancelBookingInput = {},
): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/${encodeURIComponent(bookingId)}/cancel`,
    { method: 'POST', body: input },
  );
}

export function completeBooking(
  bookingId: string,
  input: CompleteBookingInput = {},
): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/${encodeURIComponent(bookingId)}/complete`,
    { method: 'POST', body: input },
  );
}

/**
 * Bookings and messages phase: share or change the shoot plan of an ACCEPTED
 * booking (the producer, or a team member with BOOKING_MANAGE). Send only
 * what changed: an absent key is left as it is, null clears it.
 * 409 BOOKING_INVALID_TRANSITION unless ACCEPTED; 403 BOOKING_CLOSED while
 * the talent has blocked the producer.
 */
export function updateShootPlan(bookingId: string, input: UpdateShootPlanInput): Promise<BookingView> {
  return apiRequest<BookingView>(`/bookings/${encodeURIComponent(bookingId)}/shoot-plan`, {
    method: 'PATCH',
    body: input,
  });
}

// ---------------------------------------------------------------------------
// Talent surface
// ---------------------------------------------------------------------------

export function listMyBookings(
  query: ListBookingsForTalentQuery = { limit: 20 },
): Promise<BookingListResult> {
  const search = new URLSearchParams();
  if (query.folder) search.set('folder', query.folder);
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit));
  return apiRequest<BookingListResult>(`/bookings/me?${search.toString()}`, {
    method: 'GET',
  });
}

export function getMyBooking(bookingId: string): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/me/${encodeURIComponent(bookingId)}`,
    { method: 'GET' },
  );
}

export function acceptBooking(bookingId: string): Promise<BookingView> {
  // An answered offer leaves Today's count.
  return thenBadgesChanged(
    apiRequest<BookingView>(`/bookings/${encodeURIComponent(bookingId)}/accept`, { method: 'POST', body: {} }),
  );
}

export function declineBooking(
  bookingId: string,
  input: DeclineBookingInput = {},
): Promise<BookingView> {
  return thenBadgesChanged(
    apiRequest<BookingView>(`/bookings/${encodeURIComponent(bookingId)}/decline`, { method: 'POST', body: input }),
  );
}

/**
 * "Were you paid on time?" (ON-SET Phase 6). Talent-only, write-once, and
 * only on a COMPLETED booking whose pay status was PAID.
 *
 * Errors: BOOKING_ATTESTATION_NOT_ALLOWED (409) when the booking isn't a
 * completed paid one, BOOKING_ATTESTATION_EXISTS (409) when already
 * answered — the answer cannot be revised, by design.
 */
export function attestBookingPayment(
  bookingId: string,
  input: CreatePaidAttestationInput,
): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/${encodeURIComponent(bookingId)}/paid-attestation`,
    { method: 'POST', body: input },
  );
}

/**
 * B8 — the booked talent confirms they will attend. ACCEPTED only;
 * idempotent (a repeat answers the first time). No status change. Errors:
 * BOOKING_INVALID_TRANSITION (409), BOOKING_CLOSED (403), NOT_FOUND (404).
 */
export function confirmMyBookingAttendance(bookingId: string): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/me/${encodeURIComponent(bookingId)}/confirm-attendance`,
    { method: 'POST', body: {} },
  );
}

/**
 * B8 — the talent's side of "the shoot is done". Same errors as
 * confirm-attendance, plus BOOKING_INVALID_TRANSITION with `params.shootEnd`
 * before the last shoot day has ended. Sets `talentCompletedAt` only: the
 * status stays ACCEPTED and rating still waits for COMPLETED.
 */
export function completeMyBooking(bookingId: string): Promise<BookingView> {
  return apiRequest<BookingView>(
    `/bookings/me/${encodeURIComponent(bookingId)}/complete`,
    { method: 'POST', body: {} },
  );
}
