// =============================================================================
// "We removed contact details" — telling the user when a save was redacted.
// -----------------------------------------------------------------------------
// The server strips phone numbers, emails and handles from free text (bio,
// names, notes) until a booking is accepted, and answers with the stored
// value. The app used to show "Saved" and nothing else, so the talent
// believed their number was on their profile (QA 2026-11-02). Comparing
// what was sent with what came back is the only signal the client has.
// =============================================================================

type TextFields = Readonly<Record<string, string | null | undefined>>;

function normalise(value: string | null | undefined): string {
  return (value ?? '').trim();
}

/**
 * The fields the server changed on save. A field that was not sent is
 * ignored — the server never touched it.
 */
export function redactedFields(sent: TextFields, saved: TextFields): string[] {
  return Object.keys(sent).filter(
    (key) => sent[key] !== undefined && normalise(sent[key]) !== normalise(saved[key]),
  );
}
