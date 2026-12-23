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
// Undo on a held "Not this time" never fails in silence.
// -----------------------------------------------------------------------------
// Once a held decision has been sent, decision.undo() returns false. A
// caller that ignored it would leave the producer thinking the talent was
// not told. Every screen that holds a decision builds its toast's Undo with
// undoAction, which says "Too late to undo" by name; the behaviour itself
// is tested in src/lib/applicant-decision.test.ts, this keeps the screens
// wired to it.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

const CALLERS = ['app/applications/[id].tsx', 'src/screens/projects/board/ProjectBoard.tsx'];

describe('Undo of a held decision says when it is too late', () => {
  test.each(CALLERS)('%s builds its Undo with undoAction', (file) => {
    const source = read(file);
    expect(source).toMatch(/scheduleDecision\(/);
    expect(source).toMatch(/action: undoAction\(\{/);
    // Never a bare undo whose answer is thrown away.
    expect(source).not.toMatch(/void decision\.undo\(/);
    expect(source).not.toMatch(/decision\.undo\(/);
  });
});
