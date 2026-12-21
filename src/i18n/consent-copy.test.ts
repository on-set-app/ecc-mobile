import {
  CONSENT_TICK_VERSIONS,
  ConsentContextTypeValues,
  ConsentKindValues,
  ConsentTickKindValues,
} from '../shared/constants/consents';
import { API_ERROR_CODE_COPY } from '../lib/api-error-copy';
import { consentTickCopyKey } from '../lib/consent-ticks';
import { CONSENT_UNKNOWN_KIND_KEY, consentRowCopy } from '../lib/my-consents';
import ar from './locales/ar.json';
import en from './locales/en.json';

// Stored ticks record the version of the wording the app showed, so every
// version of every tick kind must keep its own sentence in both languages:
// a new wording is a new key beside the old one, never an edit of it.

jest.mock('../lib/api', () => ({ ApiError: class ApiError extends Error {} }));

type Tree = { readonly [key: string]: string | Tree };

function lookup(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

const locales = [
  ['en', en as Tree],
  ['ar', ar as Tree],
] as const;

describe.each(locales)('%s consent copy', (_name, tree) => {
  it('has a sentence for every version of every tick kind', () => {
    const missing = ConsentTickKindValues.flatMap((kind) =>
      CONSENT_TICK_VERSIONS[kind].map((version) => consentTickCopyKey(kind, version)),
    ).filter((key) => !lookup(tree, key));
    expect(missing).toEqual([]);
  });

  it('keeps no sentence for a version the app does not know', () => {
    const ticks = (tree.consents as Tree).ticks as Tree;
    for (const [kind, versions] of Object.entries(ticks)) {
      expect(ConsentTickKindValues as readonly string[]).toContain(kind);
      const known: readonly string[] = CONSENT_TICK_VERSIONS[kind as (typeof ConsentTickKindValues)[number]];
      expect(Object.keys(versions as Tree).filter((version) => !known.includes(version))).toEqual([]);
    }
  });

  it('names every stored kind, an unknown one and every context', () => {
    const keys = [
      ...ConsentKindValues.map((kind) => consentRowCopy({ kind, context: null }).titleKey),
      CONSENT_UNKNOWN_KIND_KEY,
      ...ConsentContextTypeValues.map((type) => consentRowCopy({ kind: 'TERMS', context: { type, id: 'x' } }).contextKey!),
    ];
    expect(keys.filter((key) => !lookup(tree, key))).toEqual([]);
  });

  it('words both tick refusals', () => {
    for (const code of ['CONSENT_KIND_NOT_ALLOWED', 'CONSENT_VERSION_UNKNOWN']) {
      expect(lookup(tree, API_ERROR_CODE_COPY[code])).toBeDefined();
    }
  });
});
