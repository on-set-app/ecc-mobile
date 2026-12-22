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

/**
 * Drop UTF-16 halves without their partner (a paste cut mid-emoji), which
 * encodeURIComponent refuses with a URIError.
 */
export function withoutLoneSurrogates(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text[i] + text[i + 1];
        i += 1;
      }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += text[i];
    }
  }
  return out;
}

function encodeField(text: string): string {
  return encodeURIComponent(withoutLoneSurrogates(text).trim());
}

/** A `mailto:` URL to support with the subject and body filled in. Never throws. */
export function supportMailUrl({ subject, body }: SupportMail): string {
  const query = [`subject=${encodeField(subject)}`, `body=${encodeField(body)}`];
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
