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
// "Discard your changes?" on the edit forms (useDiscardGuard).
// -----------------------------------------------------------------------------
// These forms threw typing away on Back or the edge swipe without a word.
// Each now holds the removal with useDiscardGuard — one hook for the header
// Back and the swipe — and lifts it (allowLeave) before it leaves after a
// successful save, so a save never asks. The rules themselves are tested in
// src/lib/unsaved-changes.test.ts; this test keeps the screens wired.
// =============================================================================

const ROOT = join(__dirname, '..', '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** Screen file → the name its guard's release is bound to. */
const GUARDED_FORMS: Readonly<Record<string, string>> = {
  'app/profile-edit.tsx': 'allowLeave',
  'src/screens/profile-complete/ProfileCompleteScreen.tsx': 'allowLeave',
  'app/projects/[id]/role-builder.tsx': 'allowLeave',
  'src/screens/projects/ProjectForm.tsx': 'allowEditLeave',
  'app/producer-profile-edit.tsx': 'allowLeave',
};

describe('edit forms ask before unsaved changes are thrown away', () => {
  test.each(Object.entries(GUARDED_FORMS))('%s holds Back and the swipe with useDiscardGuard', (file, release) => {
    const source = read(file);
    expect(source).toMatch(/from '@\/src\/design\/use-discard-guard'/);
    expect(source).toMatch(/\buseDiscardGuard\(\{/);
    // Busy while a save is in flight: the swipe cannot pop the page under it.
    expect(source).toMatch(/useDiscardGuard\(\{[\s\S]*?busy:[\s\S]*?\}\)/);
    expect(source).toMatch(new RegExp(`\\b${release}\\(\\);`));
  });

  test.each(Object.keys(GUARDED_FORMS))('%s lifts the guard before it leaves after a save', (file) => {
    const source = read(file);
    // Every navigation that follows a success toast has a release before it.
    const nav = /safeBack\(|router\.(?:replace|dismissTo)\(/g;
    let checked = 0;
    for (let m = nav.exec(source); m; m = nav.exec(source)) {
      const before = source.slice(Math.max(0, m.index - 900), m.index);
      if (!/toast\.show(?:Success|Info)\(/.test(before)) continue;
      checked += 1;
      expect(before).toMatch(/\ballow\w*Leave\(\);/);
    }
    expect(checked).toBeGreaterThan(0);
  });

  test('the guard asks with the existing "Discard your changes?" copy', () => {
    const hook = read('src/design/use-discard-guard.ts');
    for (const key of ['title', 'body', 'confirm', 'keepEditing']) {
      expect(hook).toContain(`'profile.discard.${key}'`);
    }
  });
});

describe('Edit profile saves what changed, and only that', () => {
  const source = read('app/profile-edit.tsx');

  test('the body is built from the changed fields', () => {
    expect(source).toMatch(/\bprofileEditPatch\(baseline, form,/);
  });

  test('no cleared field is sent as undefined (the server reads that as "keep")', () => {
    expect(source).not.toMatch(/=== '' \? undefined/);
  });

  test('a cleared height or weight is saved, not held back', () => {
    // The server erases them with null (profileEditPatch); nothing on this
    // screen blocks Save for an emptied height or weight any more.
    expect(source).not.toMatch(/CannotClear/);
    expect(source).not.toMatch(/blockedClears/);
  });
});
