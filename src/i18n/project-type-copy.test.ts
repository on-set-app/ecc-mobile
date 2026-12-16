import { PROJECT_TYPE_ERROR_COPY } from '../lib/project-save-error';
import { PROJECT_TYPE_FALLBACK_COPY, legacyProjectTypeCopy } from '../lib/project-types';
import { ProjectTypeValues } from '../shared/enums';
import ar from './locales/ar.json';
import en from './locales/en.json';

// Every line the project-type picker, the filter sheet and the project-type
// refusals can show exists in both languages (SET3-CONTRACT Part 3). The keys
// come from the pure modules, so a renamed key fails here rather than
// rendering the raw key.

type Tree = { readonly [key: string]: string | Tree };

function lookup(tree: Tree, path: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of path.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

const KEYS = [
  PROJECT_TYPE_FALLBACK_COPY,
  'projects.typePicker.archivedNote',
  'projects.typePicker.empty',
  'common.retry',
  'search.filters.anyInGroup',
  ...Object.values(PROJECT_TYPE_ERROR_COPY),
  ...ProjectTypeValues.map(legacyProjectTypeCopy),
];

describe('project-type copy', () => {
  it.each(KEYS)('%s exists in en and ar', (key) => {
    expect(lookup(en as Tree, key)).toBeTruthy();
    expect(lookup(ar as Tree, key)).toBeTruthy();
  });

  it('keeps the group name in the "All <group>" chip', () => {
    expect(lookup(en as Tree, 'search.filters.anyInGroup')).toContain('{{group}}');
    expect(lookup(ar as Tree, 'search.filters.anyInGroup')).toContain('{{group}}');
  });
});
