// =============================================================================
// The consent tick's sentence on Create account: "I'm 18 or older and I agree
// to the Terms and the Privacy Policy." It is ONE copy key, so the wording can
// change in one place; the two documents are marked in it as
// `<terms>…</terms>` and `<privacy>…</privacy>`, and become links. This splits
// the sentence into runs for the screen and gives the plain sentence for the
// box's accessibility label. An unmatched or unknown tag is kept as text, so a
// translation slip shows up as text rather than a lost sentence.
// =============================================================================

export type ConsentLink = 'terms' | 'privacy';

export type ConsentRun = { kind: 'text'; text: string } | { kind: ConsentLink; text: string };

const LINK_TAG = /<(terms|privacy)>(.*?)<\/\1>/g;

/** The sentence as runs of plain text and the two links, in reading order. */
export function consentSentenceRuns(sentence: string): ConsentRun[] {
  const runs: ConsentRun[] = [];
  let last = 0;
  for (const match of sentence.matchAll(LINK_TAG)) {
    const start = match.index ?? 0;
    if (start > last) runs.push({ kind: 'text', text: sentence.slice(last, start) });
    runs.push({ kind: match[1] as ConsentLink, text: match[2] });
    last = start + match[0].length;
  }
  if (last < sentence.length) runs.push({ kind: 'text', text: sentence.slice(last) });
  return runs;
}

/** The whole sentence with the link marks taken out, as the box's label reads it. */
export function consentPlainSentence(sentence: string): string {
  return consentSentenceRuns(sentence)
    .map((run) => run.text)
    .join('');
}
