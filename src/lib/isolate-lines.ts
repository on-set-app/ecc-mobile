import { isolate } from './bidi';

/**
 * Multi-line user text (a note, instructions, sides) with each line wrapped
 * in a first-strong isolate. A newline ends an isolate, so isolating the whole
 * block would only protect its first line: an English note on an Arabic
 * screen would otherwise put its full stop at the wrong end of every line
 * after the first.
 */
export function isolateLines(text: string): string {
  return text
    .split('\n')
    .map((line) => isolate(line))
    .join('\n');
}
