import { pageArtwork } from './page-artwork.generated';
import { stateArtwork } from './state-artwork.generated';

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

interface InventoryPage {
  route: string;
  kind: string | null;
  kinds?: Record<string, string>;
  align: string;
  treatment: string;
  status: string;
}

const ROOT = join(__dirname, '..', '..', '..');
const inventory = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'illustrations', 'page-inventory.json'), 'utf8'),
) as { pages: InventoryPage[] };

// Between takes palette (light + dark) without the booking-only green.
const PALETTE = new Set([
  '#242321', '#FBFAF7', '#E5E1D9', '#8A857C', '#EAE6DF', '#E8A33D',
  '#E8E4DB', '#242426', '#454448', '#A9A69F', '#F0B23E',
]);

const kinds = Object.keys(pageArtwork) as (keyof typeof pageArtwork)[];

function kindsOf(page: InventoryPage): string[] {
  return page.kind ? [page.kind] : Object.values(page.kinds ?? {});
}

describe('page artwork', () => {
  it('has a light and a dark 256-unit square for every kind', () => {
    expect(kinds.length).toBeGreaterThan(0);
    for (const kind of kinds) {
      for (const scheme of ['light', 'dark'] as const) {
        expect(pageArtwork[kind][scheme]).toMatch(/^<svg [^>]*viewBox="0 0 256 256"/);
      }
    }
  });

  it('uses only Between takes palette colours, never the booking green', () => {
    for (const kind of kinds) {
      for (const svg of Object.values(pageArtwork[kind])) {
        const colours = svg.match(/#[0-9A-Fa-f]{6}/g) ?? [];
        expect(colours.filter((c) => !PALETTE.has(c.toUpperCase()))).toEqual([]);
      }
    }
  });

  it('carries no text, raster images or mirroring transforms', () => {
    for (const kind of kinds) {
      for (const svg of Object.values(pageArtwork[kind])) {
        expect(svg).not.toMatch(/<(text|image|title)\b/);
        expect(svg).not.toMatch(/scale\(\s*-1/);
      }
    }
  });

  it('does not reuse a state illustration name', () => {
    const stateKinds = Object.keys(stateArtwork);
    expect(kinds.filter((k) => stateKinds.includes(k))).toEqual([]);
  });
});

describe('page inventory', () => {
  it('only names kinds that exist, and every kind is used', () => {
    const used = new Set(inventory.pages.flatMap(kindsOf));
    expect([...used].filter((k) => !(k in pageArtwork))).toEqual([]);
    expect(kinds.filter((k) => !used.has(k))).toEqual([]);
  });

  it('gives every page a known alignment, treatment and placement status', () => {
    for (const page of inventory.pages) {
      expect(['start', 'center']).toContain(page.align);
      expect(['include', 'replace-existing-art', 'optional']).toContain(page.treatment);
      expect(['placed', 'skipped']).toContain(page.status);
    }
  });

  it('covers every sign-up and create-project step', () => {
    const routes = inventory.pages.map((p) => p.route);
    for (const route of [
      '/auth/signup', '/auth/signin', '/auth/forgot', '/auth/reset', '/auth/name', '/verify-email',
      '/funnel/cats',
      '/funnel/skills', '/role',
      '/talent-onboarding (basics)', '/talent-onboarding (photos)', '/talent-onboarding (verify)',
      '/producer-onboarding (type)', '/producer-onboarding (about you)', '/producer-onboarding (verification)',
      '/verify-identity', '/verify-producer', '/notification-primer',
      '/projects/new', '/projects/[id]/logistics', '/projects/[id]/roles',
      '/projects/[id]/role-builder', '/projects/[id]/review', '/projects/[id]/submitted',
    ]) {
      expect(routes).toContain(route);
    }
  });
});
