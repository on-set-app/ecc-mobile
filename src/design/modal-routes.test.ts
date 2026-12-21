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
      expect.arrayContaining(['profile-edit', 'producer-profile-edit', 'projects/[id]/role-builder', 'profile-work-types']),
    );
  });

  test.each(routes)('%s draws its own bar, never the native header', (name) => {
    const source = readFileSync(routeFile(name), 'utf8');
    expect(source).not.toMatch(/\bNativeHeader\b/);
    expect(source).not.toMatch(/<Stack\.Screen\b/);
  });

  // The app-wide confirm sheet is a Modal mounted in the app root. On iOS the
  // root view controller is already presenting the modal route, so that sheet
  // cannot appear over it: Add role on a live call asked "send back to
  // review?" where nobody could see it, and saved nothing (QA 2026-12-17).
  // A modal route that asks with a sheet mounts its own host.
  test.each(routes)('%s hosts its own confirm sheet if it asks with one', (name) => {
    const source = readFileSync(routeFile(name), 'utf8');
    if (!/\buseConfirmSheet\(\)/.test(source)) return;
    expect(source).toMatch(/\bwithScreenConfirmSheet\(/);
  });
});

describe('app-wide overlays and modal sheets', () => {
  // Drawn in the app root, a toast sat under every iOS modal sheet and was
  // never seen there. The host renders in a full-window overlay on iOS,
  // mounted only while a toast shows, so it never lingers over the app.
  test('the toast host is drawn above modal sheets on iOS, only while a toast shows', () => {
    const source = readFileSync(join(ROOT, 'src', 'design', 'components', 'ToastProvider.tsx'), 'utf8');
    expect(source).toMatch(/import \{ FullWindowOverlay \} from 'react-native-screens'/);
    expect(source).toMatch(/visible\.length > 0 \? \(\s*<AboveModals>/);
    // The native default makes the overlay an accessibility-modal container:
    // VoiceOver would ignore the app while a toast shows.
    expect(source).toMatch(/<FullWindowOverlay unstable_accessibilityContainerViewIsModal=\{false\}>/);
  });

  // A sheet that never reported leaving is thrown away (sheet-presentation);
  // the chosen action waits for the fresh Modal, and a frame more, so a
  // sheet it shows at once is not refused by the controller still leaving.
  test('the confirm sheet runs an action after a lost onDismiss a frame after the remount', () => {
    const source = readFileSync(join(ROOT, 'src', 'design', 'components', 'ConfirmSheetProvider.tsx'), 'utf8');
    expect(source).toMatch(/moved\.runPending === 'nextFrame'\) pendingAfterRemountRef\.current = true/);
    expect(source).toMatch(/requestAnimationFrame\(runPending\)[\s\S]*\[sheet\.generation, runPending\]/);
  });
});
