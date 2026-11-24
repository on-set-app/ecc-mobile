import {
  DIALECT_SECTION_IDS,
  dialectSections,
  sortDialects,
  toggleDialect,
} from './dialect-sections';
import { ARABIC_DIALECTS, DIALECT_PICKER_ORDER, EGYPTIAN_DIALECTS } from '../shared/enums';

describe('dialectSections', () => {
  const sections = dialectSections();

  it('lists the Egyptian group, then the Arabic group, then Other on its own', () => {
    expect(sections.map((s) => s.id)).toEqual([
      DIALECT_SECTION_IDS.EGYPTIAN,
      DIALECT_SECTION_IDS.ARABIC,
      DIALECT_SECTION_IDS.OTHER,
    ]);
    expect(sections[0].dialects).toEqual(EGYPTIAN_DIALECTS);
    expect(sections[1].dialects).toEqual(ARABIC_DIALECTS);
    expect(sections[2].dialects).toEqual(['OTHER']);
  });

  it('titles the two groups and leaves Other untitled', () => {
    expect(sections[0].titleKey).toBe('dialects.groups.EGYPTIAN');
    expect(sections[1].titleKey).toBe('dialects.groups.ARABIC');
    expect(sections[2].titleKey).toBeNull();
  });

  it('covers every dialect exactly once, in picker order', () => {
    expect(sections.flatMap((s) => s.dialects)).toEqual(DIALECT_PICKER_ORDER);
  });
});

describe('sortDialects', () => {
  it('puts stored dialects in picker order and drops repeats', () => {
    expect(sortDialects(['MSA', 'EGYPTIAN', 'OTHER', 'SAIDI', 'MSA'])).toEqual([
      'EGYPTIAN',
      'SAIDI',
      'MSA',
      'OTHER',
    ]);
  });

  it('keeps a value it does not know (a newer server) at the end instead of dropping it', () => {
    expect(sortDialects(['ZANZIBARI', 'MSA', 'EGYPTIAN'])).toEqual(['EGYPTIAN', 'MSA', 'ZANZIBARI']);
  });
});

describe('toggleDialect', () => {
  it('adds and removes without mutating', () => {
    const list = ['EGYPTIAN'] as const;
    expect(toggleDialect(list, 'SAIDI')).toEqual(['EGYPTIAN', 'SAIDI']);
    expect(toggleDialect(list, 'EGYPTIAN')).toEqual([]);
    expect(list).toEqual(['EGYPTIAN']);
  });

  it('refuses to add past the max but always lets a pick go', () => {
    const full = ['EGYPTIAN', 'SAIDI'] as const;
    expect(toggleDialect(full, 'MSA', 2)).toBe(full);
    expect(toggleDialect(full, 'SAIDI', 2)).toEqual(['EGYPTIAN']);
  });

  it('has no cap when no max is given', () => {
    expect(toggleDialect(DIALECT_PICKER_ORDER.slice(0, 13), 'OTHER')).toHaveLength(14);
  });
});
