import { ROLE_FORM_FIELDS, checkRoleForm, makeInitialRoleForm } from './role-form';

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
// Gender is a required answer, so it is never behind a closed section.
// -----------------------------------------------------------------------------
// It sat inside the collapsed "Appearance & availability" disclosure: a new
// role looked complete, Add refused it, and the answer it wanted was hidden.
// It now sits in the open beside Talent type, its error under it, and the
// disclosure holds only the optional look (height, weight).
// =============================================================================

const t = ((key: string) => key) as never;

const SOURCE = readFileSync(join(__dirname, '..', '..', 'app', 'projects', '[id]', 'role-builder.tsx'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('the role builder\'s gender field', () => {
  it('is still required, with its own message', () => {
    const check = checkRoleForm(makeInitialRoleForm(), t);
    expect(check.ok).toBe(false);
    expect(!check.ok && check.errors.gender).toBe('projects.role.errors.gender');
  });

  it('comes right after Talent type in screen order (the first error scrolled to)', () => {
    const order = [...ROLE_FORM_FIELDS];
    expect(order.indexOf('gender')).toBe(order.indexOf('category') + 1);
  });

  it('sits outside the Appearance disclosure, after Talent type and before how many', () => {
    const disclosureStart = SOURCE.indexOf('<Disclosure');
    const disclosureEnd = SOURCE.indexOf('</Disclosure>');
    const gender = SOURCE.indexOf("errorFor('gender')");
    const category = SOURCE.indexOf("errorFor('category')");
    const headcount = SOURCE.indexOf("label={t('projects.role.headcountLabel')}");
    expect(disclosureStart).toBeGreaterThan(-1);
    expect(gender).toBeGreaterThan(-1);
    expect(gender > disclosureStart && gender < disclosureEnd).toBe(false);
    expect(gender).toBeGreaterThan(category);
    expect(gender).toBeLessThan(headcount);
    // One place shows its error: the field, never the section.
    expect(SOURCE.match(/errorFor\('gender'\)/g)).toHaveLength(1);
  });

  it('no longer opens the disclosure: only the look does', () => {
    const open = SOURCE.slice(SOURCE.indexOf('const appearanceOpen'), SOURCE.indexOf('setAppearanceForced(true)'));
    expect(open).not.toMatch(/gender/);
    expect(open).toMatch(/heightMin/);
  });
});
