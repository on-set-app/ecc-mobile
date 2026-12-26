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

// Help & support and Report a concern: Submit rides on the keyboard (a
// BottomBar under the scrolling body, the app's pattern), with the form's one
// message beside it, and Next on Subject moves to Message.

const ROOT = join(__dirname, '..', '..', '..');
const read = (path: string) =>
  readFileSync(join(ROOT, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe.each(['app/support.tsx', 'app/report.tsx'])('%s', (path) => {
  const code = read(path);

  it('puts Submit and the form message in a BottomBar, not in the scrolling body', () => {
    expect(code).toMatch(/bottomBar=\{[\s\S]*?<BottomBar>[\s\S]*?<FormMessage[\s\S]*?<Button[\s\S]*?<\/BottomBar>/);
    expect(code.match(/<Button\b/g)).toHaveLength(1);
    expect(code.match(/<FormMessage\b/g)).toHaveLength(1);
  });
});

describe('SettingsPage', () => {
  const page = read('src/screens/settings/SettingsPage.tsx');

  it('pins the bottom bar under the scrolling body, inside the keyboard avoider', () => {
    expect(page).toMatch(/<\/KeyboardScrollView>\s*\{bottomBar\}\s*<\/KeyboardAvoider>/);
  });

  it('leaves the bottom inset to the bar', () => {
    expect(page).toContain('edges={bottomBar && !state ? EDGES_ABOVE_BOTTOM_BAR : undefined}');
  });
});

describe('Help & support Next key', () => {
  it('moves from Subject to Message', () => {
    const code = read('app/support.tsx');
    expect(code).toMatch(/returnKeyType="next"[\s\S]*?onSubmitEditing=\{\(\) => form\.focus\('message'\)\}/);
  });
});
