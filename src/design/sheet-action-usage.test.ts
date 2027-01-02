// The app's tsconfig has no Node types; Jest runs this under Node, so the
// modules it reads files with are typed here, narrowly.
interface DirentLike {
  name: string;
  isDirectory(): boolean;
}
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { withFileTypes: true }): DirentLike[];
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync, readdirSync } = require('fs');
const { join } = require('path');

// DESIGN.md, Sheets: a sheet that filters, picks a date or edits carries its
// verb as the round gold check trailing the bar (SheetConfirmButton); a sheet
// that sends or ends something has only the close button on top and one
// full-width action at its foot. The shared bars do it for their callers; a
// sheet that draws its own bar inside a <Modal> must ask for `prominent`,
// not the plain-text `emphasized` verb of a pushed screen's header.

const ROOT = join(__dirname, '..', '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

function headerTextButtons(source: string): string[] {
  return source.match(/<HeaderTextButton\b[\s\S]*?\/>/g) ?? [];
}

const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('sheet primary action usage', () => {
  test('FormSheet draws its verb as the round gold check, labelled, and no text verb', () => {
    const source = read('src/design/components/FormSheet.tsx');
    expect(source).toMatch(/<SheetConfirmButton\s+label=\{verb\.label\}/);
    expect(headerTextButtons(source)).toEqual([]);
  });

  test('FormSheet draws its action as one full-width button at the foot, red for danger', () => {
    const source = read('src/design/components/FormSheet.tsx');
    expect(source).toMatch(/<Button\s+label=\{action\.label\}[\s\S]*?fullWidth/);
    expect(source).toMatch(/action\.tone === 'danger' \? 'danger' : 'primary'/);
    // No free-form footer: an action is named, never a slot.
    expect(source).not.toMatch(/\bfooter\??:/);
  });

  test('SheetHeader draws an emphasized trailing verb as the round check, Cancel as the round close button', () => {
    const source = read('src/design/components/SheetHeader.tsx');
    expect(source).toMatch(/rightAction\.emphasized \? \(\s*<SheetConfirmButton/);
    expect(source).toMatch(/<SheetCloseButton label=\{leftAction\.label\}/);
  });

  test('the close button is the sheets\' warm tint, not glass of its own', () => {
    expect(read('src/design/components/SheetCloseButton.tsx')).toMatch(/<RoundButton[\s\S]*?\btinted\b/);
  });

  // The approved rule, sheet by sheet: filters, dates and edits carry the
  // round check; what sends or ends something carries the foot action.
  const CHECK_SHEETS = [
    'src/screens/search/RoleFilterSheet.tsx',
    'src/screens/TalentSearchFilterSheet.tsx',
    'src/design/components/DateField.tsx',
    'src/screens/talent-wizard/MonthField.tsx',
    'src/screens/projects/RoleSkillPicker.tsx',
    'src/screens/booking/ShootPlanSheet.tsx',
  ];
  const ACTION_SHEETS = [
    'src/screens/InviteToApplySheet.tsx',
    'app/applications/[id].tsx',
    'app/threads/[id].tsx',
    'src/screens/booking/AcceptOfferSheet.tsx',
    'src/screens/ReportSheet.tsx',
    'src/screens/block/BlockProducerSheet.tsx',
    'src/screens/booking/BookingReasonSheet.tsx',
  ];
  test.each(CHECK_SHEETS)('%s: the round check in the bar, no foot action', (file) => {
    const source = read(file);
    expect(source).toMatch(/\bverb=\{/);
    expect(source).not.toMatch(/\baction=\{\{/);
  });
  test.each(ACTION_SHEETS)('%s: only the close button on top, the action at the foot', (file) => {
    const source = read(file);
    expect(source).toMatch(/\baction=\{\{/);
    expect(source).not.toMatch(/\bverb=\{/);
  });
  test.each(['src/screens/block/BlockProducerSheet.tsx', 'src/screens/booking/BookingReasonSheet.tsx'])(
    '%s: blocking, declining and cancelling are red',
    (file) => {
      expect(read(file)).toMatch(/action=\{\{[\s\S]*?tone: 'danger'/);
    },
  );

  test('FormSheet draws its leading Cancel or Back as the round close button, labelled', () => {
    const source = read('src/design/components/FormSheet.tsx');
    expect(source).toMatch(/<SheetCloseButton\s+label=\{leadingAction\?\.label \?\? cancelText\}/);
    expect(headerTextButtons(source).filter((b) => /cancelText/.test(b))).toEqual([]);
  });

  test('the composer uses the shared SendButton', () => {
    const source = read('app/threads/[id].tsx');
    expect(source).toMatch(/<SendButton\b/);
    expect(source).not.toMatch(/function SendButton\b/);
  });

  const sheetFiles = [...tsxFiles(join(ROOT, 'app')), ...tsxFiles(join(ROOT, 'src'))].filter((file) =>
    /<Modal\b/.test(readFileSync(file, 'utf8')),
  );

  // What this covers: every <HeaderTextButton> in a file that renders a
  // <Modal>. A way out (Cancel, Back) is the round SheetCloseButton and the
  // verb the round SheetConfirmButton, never text, so no text button is left
  // in a drawn sheet's bar. It does not see bars built from other components
  // or a Modal rendered from another file.
  test.each(sheetFiles.map((file) => [file.slice(ROOT.length + 1), file]))(
    '%s: a drawn sheet has no text button in its bar',
    (_name, file) => {
      expect(headerTextButtons(readFileSync(file, 'utf8'))).toEqual([]);
    },
  );
});
