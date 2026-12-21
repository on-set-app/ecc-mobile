// =============================================================================
// Script runs — split a string into Arabic and Latin runs, so each run can be
// set in its own face (Plex Sans Arabic for Arabic, Inter for Latin script
// and digits; DESIGN.md, Type). Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// A character is Arabic (the Arabic blocks and presentation forms), Latin
// (ASCII and Latin-1 / Extended letters and the digits 0-9), or neutral
// (spaces, punctuation, symbols, emoji). Neutrals never start a run: they
// join the run they sit in, and leading neutrals join the first strong run,
// so a run boundary only falls where the script really changes. The text of
// the runs, joined, is always the input.
// =============================================================================

export const Scripts = {
  Arabic: 'arabic',
  Latin: 'latin',
} as const;

export type Script = (typeof Scripts)[keyof typeof Scripts];

export interface ScriptRun {
  readonly script: Script;
  readonly text: string;
}

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN = /[0-9A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]/;

function scriptOf(char: string): Script | null {
  if (ARABIC.test(char)) return Scripts.Arabic;
  if (LATIN.test(char)) return Scripts.Latin;
  return null;
}

/**
 * The runs of `text`. A string with no strong character is one run in
 * `fallback` (the locale's own script).
 */
export function scriptRuns(text: string, fallback: Script): ScriptRun[] {
  const runs: { script: Script | null; text: string }[] = [];
  for (const char of text) {
    const script = scriptOf(char);
    const last = runs[runs.length - 1];
    if (!last) {
      runs.push({ script, text: char });
    } else if (script === null || last.script === script) {
      last.text += char;
    } else if (last.script === null) {
      // Leading neutrals join the first strong run.
      last.script = script;
      last.text += char;
    } else {
      runs.push({ script, text: char });
    }
  }
  return runs.map((run) => ({ script: run.script ?? fallback, text: run.text }));
}

/** True when the string has a run in a script other than `base`. */
export function needsScriptRuns(text: string, base: Script): boolean {
  const other = base === Scripts.Arabic ? LATIN : ARABIC;
  return other.test(text);
}

/**
 * Which script's line box a string needs. Arabic marks need the taller box,
 * so an English string with any Arabic in it takes the Arabic line height;
 * an Arabic UI always does. `null` (children that are not plain text) keeps
 * the locale's own.
 */
export function lineBoxScript(text: string | null, base: Script): Script {
  if (base === Scripts.Arabic) return Scripts.Arabic;
  return text !== null && ARABIC.test(text) ? Scripts.Arabic : Scripts.Latin;
}
