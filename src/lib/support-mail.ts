// =============================================================================
// Support mail — the live flow behind Help & support and Report a concern.
// -----------------------------------------------------------------------------
// There is no support inbox API: a support request or a general concern (one
// not about a profile, a project or a message, which have their own report
// sheet and endpoint) is written in the app and sent from the person's own
// email app, addressed to support. These helpers build that email; the
// screens open it and, where no email app is set up, show the address.
// =============================================================================

/** Where support requests and general concerns go. */
export const SUPPORT_EMAIL = 'support@on-set.app';

/** Longest subject and message the forms take (a mailto URL has to stay short). */
export const SUPPORT_SUBJECT_MAX = 120;
export const SUPPORT_MESSAGE_MAX = 1000;

/** The kinds of concern the Report a concern form offers, in display order. */
export const CONCERN_REASONS = [
  'suspiciousCasting',
  'harassment',
  'misleadingProfile',
  'privacy',
  'other',
] as const;
export type ConcernReason = (typeof CONCERN_REASONS)[number];

export interface SupportMail {
  subject: string;
  body: string;
}

/** A `mailto:` URL to support with the subject and body filled in. */
export function supportMailUrl({ subject, body }: SupportMail): string {
  const query = [`subject=${encodeURIComponent(subject.trim())}`, `body=${encodeURIComponent(body.trim())}`];
  return `mailto:${SUPPORT_EMAIL}?${query.join('&')}`;
}

/** True once both fields hold something other than spaces. */
export function isSupportRequestReady(subject: string, message: string): boolean {
  return subject.trim().length > 0 && message.trim().length > 0;
}

/**
 * The concern email: the subject names the kind (already in the person's
 * language), the body carries what they wrote.
 */
export function concernMail({
  subjectPrefix,
  reasonLabel,
  details,
}: {
  /** "Report a concern" in the person's language. */
  subjectPrefix: string;
  reasonLabel: string;
  details: string;
}): SupportMail {
  return { subject: `${subjectPrefix}: ${reasonLabel}`, body: details };
}
