import { fieldLocked, fieldLockProps } from './input-lock';

// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

// =============================================================================
// A field locked while a form saves takes no typing (src/design/input-lock.ts).
// -----------------------------------------------------------------------------
// The shared Input spread the caller's props and then set
// `editable={!disabled}`, so every `editable={!saving}` caller (the support,
// report, notes, invite, client-link, offer and booking sheets) stayed open
// while saving, and text typed then was lost. The chat composer is the
// exception on purpose: it clears on Send and never waits for the answer.
// =============================================================================

const ROOT = join(__dirname, '..', '..');

/** The code without its comments, so a comment naming a prop is not a use. */
function codeOf(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** Each `<TextInput …>` opening tag (props may hold arrows and braces). */
function textInputTags(code: string): string[] {
  const tags: string[] = [];
  const re = /<TextInput\b/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(code))) {
    let depth = 0;
    let i = match.index + match[0].length;
    for (; i < code.length; i += 1) {
      const c = code[i];
      if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      else if (c === '>' && depth === 0 && code[i - 1] !== '=') break;
    }
    tags.push(code.slice(match.index, i + 1));
  }
  return tags;
}

describe('fieldLocked', () => {
  it('locks on disabled, editable={false} or readOnly', () => {
    expect(fieldLocked({ disabled: true })).toBe(true);
    expect(fieldLocked({ editable: false })).toBe(true);
    expect(fieldLocked({ readOnly: true })).toBe(true);
  });

  it('stays open when nothing asks for a lock', () => {
    expect(fieldLocked({})).toBe(false);
    expect(fieldLocked({ disabled: false, editable: true, readOnly: false })).toBe(false);
  });

  it('never lets one prop reopen a field another locked', () => {
    // Before: readOnly={false} (a form card's default) won over disabled.
    expect(fieldLocked({ disabled: true, readOnly: false })).toBe(true);
    expect(fieldLocked({ editable: false, readOnly: false })).toBe(true);
    expect(fieldLocked({ readOnly: true, editable: true })).toBe(true);
  });

  it('hands the TextInput both props from the one answer', () => {
    expect(fieldLockProps(true)).toEqual({ editable: false, readOnly: true });
    expect(fieldLockProps(false)).toEqual({ editable: true, readOnly: false });
  });
});

describe('the shared Input', () => {
  const code = codeOf('src/design/components/Input.tsx');
  const [tag] = textInputTags(code);

  it('takes editable and readOnly out of the spread props', () => {
    // Destructured beside `disabled`, so `...rest` never carries them.
    expect(code).toMatch(/\{\s*label,[\s\S]*?\bdisabled,\s*editable,\s*readOnly,[\s\S]*?\.\.\.rest\s*\}/);
    expect(code).toMatch(/fieldLocked\(\{\s*disabled,\s*editable,\s*readOnly\s*\}\)/);
  });

  it('sets the lock after the caller\'s props, never a bare editable', () => {
    expect(tag).toBeDefined();
    const spread = tag.indexOf('{...rest}');
    const lock = tag.indexOf('{...fieldLockProps(locked)}');
    expect(spread).toBeGreaterThan(-1);
    expect(lock).toBeGreaterThan(spread);
    expect(/\beditable=/.test(tag)).toBe(false);
    expect(/\breadOnly=/.test(tag)).toBe(false);
  });

  it('tells screen readers a locked field is unavailable', () => {
    expect(tag).toMatch(/accessibilityState=\{\{[^}]*disabled:\s*locked/);
  });

  it('keeps a locked field\'s text readable: secondary on the chip fill', () => {
    // Both pairs are checked by scripts/check-contrast.ts (chip, card).
    expect(code).toMatch(/locked\s*\?\s*\{\s*backgroundColor:\s*theme\.chip/);
    expect(code).toMatch(/color:\s*locked\s*\?\s*theme\.text\.secondary\s*:\s*theme\.text\.primary/);
    // No focus ring on a field that cannot be typed in.
    expect(code).toMatch(/showFocus\s*=\s*focused\s*&&\s*!locked/);
  });
});

describe('the chat composer', () => {
  const code = codeOf('app/threads/[id].tsx');
  const [tag] = textInputTags(code);

  // Send clears the box at once and the message goes on in its own bubble
  // (src/lib/chat-outbox.ts), so nothing a send's answer does can wipe what
  // is typed next: the field takes every keystroke, sending or not.
  it('takes typing while a message sends, and clears at once on Send', () => {
    expect(tag).toBeDefined();
    expect(tag).toMatch(/onChangeText=\{onChange\}/);
    expect(code).not.toMatch(/if \(!sending\) onChange/);
    expect(tag).not.toMatch(/busy:\s*sending/);
    // The clear sits in onSend itself, before the send is queued.
    const onSend = code.slice(code.indexOf('const onSend = useCallback('));
    const clear = onSend.indexOf("setBody('')");
    const queue = onSend.indexOf('deliver(clientKey, trimmed, sentQuote)');
    expect(clear).toBeGreaterThan(-1);
    expect(queue).toBeGreaterThan(clear);
  });
});
