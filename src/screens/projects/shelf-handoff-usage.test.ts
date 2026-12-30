// The app's tsconfig has no Node types; Jest runs this under Node.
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

// Finish, Archive and Delete draft on a project page land on their shelf of
// the Projects tab (flow 19): the page asks for the shelf before it goes
// back, and the tab takes it when it regains focus.

const ROOT = join(__dirname, '..', '..', '..');
const read = (path: string) =>
  readFileSync(join(ROOT, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('project page actions → Projects shelf', () => {
  const actions = read('src/screens/projects/useProjectActions.ts');
  const tab = read('app/(tabs)/projects/index.tsx');

  it('asks for the shelf right before going back to Projects', () => {
    expect(actions).toMatch(/requestProjectShelf\(segment\);\s*router\.dismissTo\(/);
  });

  it('uses the shared map for Finish, Archive and Delete draft', () => {
    expect(actions).toContain('toShelf(SHELF_AFTER[action])');
    expect(actions).toContain('toShelf(SHELF_AFTER.deleteDraft)');
    expect(actions).not.toMatch(/toShelf\('/);
  });

  it('opens the asked-for shelf when the tab regains focus', () => {
    expect(tab).toMatch(/useFocusEffect\([\s\S]*?takeProjectShelf\(\)[\s\S]*?setSegment\(shelf\)/);
  });
});
