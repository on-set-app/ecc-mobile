// =============================================================================
// Support requests — what Help & support and Report a concern submit: a
// support request (subject and message) and a general concern (one not
// about a profile, a project or a message, which have their own report
// sheet and endpoint). The forms call submitSupportRequest and
// submitGeneralConcern and act on the outcome: 'sent' (the server has it),
// 'handedOff' (passed on, delivery unknown) or 'failed'.
//
// Interim, until the support and general-report endpoints exist: the
// request is handed to the person's email app, addressed to support, with
// the subject and body filled in (`openMailApp`, which also tells the person
// the address when no email app is set up). That is never 'sent': the app
// cannot know the email went out.
// =============================================================================

/** Where support requests and general concerns go. */
export const SUPPORT_EMAIL = 'support@on-set.app';

/** Longest subject and message the forms take. */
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

export interface SupportRequest {
  subject: string;
  message: string;
}

export interface GeneralConcern {
  reason: ConcernReason;
  details: string;
  /** The reason in the person's language, for the email subject. */
  reasonLabel: string;
  /** "Report a concern" in the person's language, for the email subject. */
  subjectPrefix: string;
}

/** How a submit ended. Only 'sent' means the request is known to have arrived. */
export type SubmitOutcome = 'sent' | 'handedOff' | 'failed';

export interface SubmitDeps {
  /** Opens a mailto URL; resolves false when no email app took it. */
  openMailApp: (url: string) => Promise<boolean>;
}

/** True once both fields hold something other than spaces. */
export function isSupportRequestReady({ subject, message }: SupportRequest): boolean {
  return subject.trim().length > 0 && message.trim().length > 0;
}

/** The concern form may be submitted: a reason, a description and the good-faith tick. */
export function isConcernReady(input: {
  reason: ConcernReason | null;
  details: string;
  goodFaith: boolean;
}): boolean {
  return input.reason !== null && input.details.trim().length > 0 && input.goodFaith;
}

async function handOff(url: string, deps: SubmitDeps): Promise<SubmitOutcome> {
  return (await deps.openMailApp(url)) ? 'handedOff' : 'failed';
}

export function submitSupportRequest(request: SupportRequest, deps: SubmitDeps): Promise<SubmitOutcome> {
  return handOff(supportMailUrl(request.subject, request.message), deps);
}

export function submitGeneralConcern(concern: GeneralConcern, deps: SubmitDeps): Promise<SubmitOutcome> {
  return handOff(supportMailUrl(`${concern.subjectPrefix}: ${concern.reasonLabel}`, concern.details), deps);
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
export function supportMailUrl(subject: string, body: string): string {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeField(subject)}&body=${encodeField(body)}`;
}
