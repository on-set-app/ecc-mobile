import { VERIFICATION_DOC_MAX_BYTES } from '../shared/constants/trust';
import type {
  CreateVerificationDocUrlInput,
  CreateVerificationInput,
  VerificationDocUrlView,
  VerificationView,
} from '../shared/dto/verification';
import type { ProducerIdMethod } from '../shared/enums';
import { ApiError, apiRequest } from './api';
import {
  isSummaryRouteMissing,
  parseVerificationSummary,
  type ProducerVerificationSummary,
} from './producer-verification';
import { latestIdentityVerification, latestProducerIdentityVerification } from './verification-status';

// =============================================================================
// Verification SDK.
// -----------------------------------------------------------------------------
// Since ON-SET Phase 6 this covers BOTH roles: producers filing licences and
// talents filing identity documents. Admin review endpoints stay out of the
// mobile client — those live in the (eventual) admin console.
//
// Error codes: ./verification-error-codes (re-exported here).
// =============================================================================

export { VERIFICATION_ERROR_CODES } from './verification-error-codes';

export function submitVerification(
  input: CreateVerificationInput,
): Promise<VerificationView> {
  return apiRequest<VerificationView>('/verifications', { method: 'POST', body: input });
}

export function listOwnVerifications(): Promise<VerificationView[]> {
  return apiRequest<VerificationView[]>('/verifications/me', { method: 'GET' });
}

/**
 * Round 4 set 2 — the producer account's verification in one read. Null on a
 * server from before the route existed (404): the caller falls back to what
 * the check rows say. Any other failure throws.
 */
export async function loadProducerVerificationSummary(): Promise<ProducerVerificationSummary | null> {
  try {
    return parseVerificationSummary(
      await apiRequest<unknown>('/verifications/me/summary', { method: 'GET' }),
    );
  } catch (err) {
    if (err instanceof ApiError && isSummaryRouteMissing(err.status)) return null;
    throw err;
  }
}

/** The summary for surfaces that only decorate: any failure reads as "no summary". */
export function loadProducerVerificationSummaryQuietly(): Promise<ProducerVerificationSummary | null> {
  return loadProducerVerificationSummary().catch(() => null);
}

export function getVerificationDocUploadUrl(
  input: CreateVerificationDocUrlInput,
): Promise<VerificationDocUrlView> {
  return apiRequest<VerificationDocUrlView>('/verifications/upload-url', {
    method: 'POST',
    body: input,
  });
}

/** Thrown when the picked file is too large to upload. */
export class VerificationDocTooLargeError extends Error {
  constructor(readonly sizeBytes: number) {
    super(`Document is ${sizeBytes} bytes, over the ${VERIFICATION_DOC_MAX_BYTES} limit`);
    this.name = 'VerificationDocTooLargeError';
  }
}

/**
 * Upload one side of an identity document to the private prefix and return
 * its object KEY.
 *
 * Deliberately NOT modelled on uploadThumbnailFromUri, which swallows every
 * failure and returns null so the caller can carry on without a thumbnail.
 * There is no degraded path here: a verification without its document is a
 * request a reviewer can only reject. Failures throw.
 */
export async function uploadVerificationDocument(
  localUri: string,
  contentType: CreateVerificationDocUrlInput['contentType'] = 'image/jpeg',
): Promise<string> {
  const res = await fetch(localUri);
  if (!res.ok) throw new Error('Could not read the selected file');
  const blob = await res.blob();
  if (!Number.isFinite(blob.size) || blob.size <= 0) {
    throw new Error('The selected file is empty');
  }
  // Checked client-side so an 8MB photo fails instantly on the device rather
  // than after a slow upload over a phone connection.
  if (blob.size > VERIFICATION_DOC_MAX_BYTES) {
    throw new VerificationDocTooLargeError(blob.size);
  }

  const signed = await getVerificationDocUploadUrl({
    contentType,
    sizeBytes: blob.size,
  });

  const putRes = await fetch(signed.uploadUrl, {
    method: 'PUT',
    body: blob,
    headers: signed.headers,
  });
  if (!putRes.ok) throw new Error('Upload failed');

  // The KEY, never a URL — the presign response has no public URL to return.
  return signed.key;
}

/**
 * `producerIdMethod` (round 4 set 2) says how an INDIVIDUAL producer proves
 * their identity. Absent on an older server: read it with producerIdMethodOf.
 */
export interface IdentityVerificationConfig {
  enabled: boolean;
  environment: 'disabled' | 'sandbox' | 'live';
  producerIdMethod?: ProducerIdMethod;
}

export function getIdentityVerificationConfig(): Promise<IdentityVerificationConfig> {
  return apiRequest('/verifications/identity/config', { method: 'GET' });
}

export function startIdentityVerification(language: 'en' | 'ar'): Promise<import('../shared/dto/verification').IdentitySessionView> {
  return apiRequest('/verifications/identity/session', { method: 'POST', body: { language } });
}

export function refreshIdentityVerification(id: string): Promise<VerificationView> {
  return apiRequest(`/verifications/identity/${encodeURIComponent(id)}/refresh`, { method: 'POST' });
}

function reconcile(latest: VerificationView | null): Promise<VerificationView | null> | VerificationView | null {
  return latest?.provider === 'DIDIT' && latest.status === 'PENDING' ? refreshIdentityVerification(latest.id) : latest;
}

/** Read the backend verdict and reconcile a pending Didit session on return. */
export async function loadLatestIdentityVerification(): Promise<VerificationView | null> {
  return reconcile(latestIdentityVerification(await listOwnVerifications()));
}

/** The same for a producer: their national ID only, never a passport. */
export async function loadLatestProducerIdentityVerification(): Promise<VerificationView | null> {
  return reconcile(latestProducerIdentityVerification(await listOwnVerifications()));
}
