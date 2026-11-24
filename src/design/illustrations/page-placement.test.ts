// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in modal-routes.test).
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

// Guards decision 11's placement pass against drift: every page the inventory
// marks as placed really draws its art, through the shared component, and a
// page marked skipped does not. There are no screen render tests in this app,
// so the source is the contract (as in modal-routes.test).

interface InventoryPage {
  route: string;
  file: string;
  kind: string | null;
  kinds?: Record<string, string>;
  align: string;
  status: string;
}

const ROOT = join(__dirname, '..', '..', '..');
const inventory = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'illustrations', 'page-inventory.json'), 'utf8'),
) as { pages: InventoryPage[] };

const COMPONENT_IMPORT = '@/src/design/illustrations/PageIllustration';
/**
 * Pages that place the art themselves: the welcome carousel (swipe motion),
 * legal (sticky segment) and the project Review step (the cover's hero slot).
 */
const SELF_WRAPPED = new Set(['/welcome', '/legal', '/projects/[id]/review']);

/** Pages that show the art in one state only, and the source that says so. */
const CONDITIONAL: Record<string, RegExp> = {
  // Review: the slate only while the project has no cover.
  '/projects/[id]/review': /cover\.shown \? <ProjectCover\b[^?]*: <PageIllustration\b/,
  // Roles: the rail only while the roles list is a wizard step (a draft).
  '/projects/[id]/roles': /visible=\{isDraft\}/,
  // Role sheet: wizard only (a draft's role), not on a live call.
  '/projects/[id]/role-builder': /visible=\{inWizard\}/,
};

function source(page: InventoryPage): string {
  return readFileSync(join(ROOT, page.file), 'utf8');
}

function kindsOf(page: InventoryPage): string[] {
  return page.kind ? [page.kind] : Object.values(page.kinds ?? {});
}

function quoted(kind: string): RegExp {
  return new RegExp(`["']${kind}["']`);
}

const placed = inventory.pages.filter((p) => p.status === 'placed');
const skipped = inventory.pages.filter((p) => p.status === 'skipped');

describe('page illustration placement', () => {
  it('has placed pages to check', () => {
    expect(placed.length).toBeGreaterThan(0);
  });

  it.each(placed.map((p) => [p.route, p] as const))('%s draws its art', (_route, page) => {
    const src = source(page);
    expect(src).toContain(COMPONENT_IMPORT);
    for (const kind of kindsOf(page)) expect(src).toMatch(quoted(kind));
  });

  it.each(placed.filter((p) => !SELF_WRAPPED.has(p.route)).map((p) => [p.route, p] as const))(
    '%s spaces it with the shared wrapper',
    (_route, page) => {
      expect(source(page)).toMatch(/<WithPageIllustration\b|<StepHeader\b/);
    },
  );

  it.each(placed.filter((p) => p.align === 'center').map((p) => [p.route, p] as const))(
    '%s centres it above its centred title',
    (_route, page) => {
      expect(source(page)).toMatch(/align="center"/);
    },
  );

  it('leaves every inventory page placed or skipped', () => {
    expect(placed.length + skipped.length).toBe(inventory.pages.length);
  });

  it.each(Object.entries(CONDITIONAL))('%s shows its art only in its own state', (route, rule) => {
    const page = placed.find((p) => p.route === route);
    expect(page).toBeDefined();
    expect(source(page as InventoryPage)).toMatch(rule);
  });

  it.each(skipped.map((p) => [p.route, p] as const))('%s stays without art', (_route, page) => {
    expect(source(page)).not.toContain(COMPONENT_IMPORT);
  });

  it('never mirrors the art on a placed page', () => {
    for (const page of placed) {
      const src = source(page);
      // A mirrored illustration would read as a different object in Arabic.
      expect(src).not.toMatch(/PageIllustration[^>]*scaleX/);
    }
  });
});
