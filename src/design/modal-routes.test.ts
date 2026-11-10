// The app's tsconfig has no Node types; Jest runs this under Node, so the
// two modules it reads files with are typed here, narrowly.
interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { existsSync, readFileSync } = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join } = require('path');

// Modal routes must draw their bar in content (SheetHeader). Switching the
// native header on from inside a modal screen froze those screens on iPhone
// (TestFlight 4.1 / 5.3: Edit profile spun forever, Add role froze), and the
// web preview cannot show it — so this test is the guard.

const ROOT = join(__dirname, '..', '..');
const layout = readFileSync(join(ROOT, 'app', '_layout.tsx'), 'utf8');

/** Route names registered with a modal presentation in the root stack. */
function modalRoutes(): string[] {
  const names: string[] = [];
  const screen = /<Stack\.Screen\s+name="([^"]+)"([\s\S]*?)\/>/g;
  for (let m = screen.exec(layout); m; m = screen.exec(layout)) {
    if (/presentation:\s*'(modal|fullScreenModal|formSheet)'/.test(m[2])) names.push(m[1]);
  }
  return names;
}

function routeFile(name: string): string {
  const direct = join(ROOT, 'app', `${name}.tsx`);
  return existsSync(direct) ? direct : join(ROOT, 'app', name, 'index.tsx');
}

describe('modal routes', () => {
  const routes = modalRoutes();

  test('the layout registers the modal sheets we know about', () => {
    expect(routes).toEqual(
      expect.arrayContaining(['profile-edit', 'producer-profile-edit', 'projects/[id]/role-builder']),
    );
  });

  test.each(routes)('%s draws its own bar, never the native header', (name) => {
    const source = readFileSync(routeFile(name), 'utf8');
    expect(source).not.toMatch(/\bNativeHeader\b/);
    expect(source).not.toMatch(/<Stack\.Screen\b/);
  });
});
