import {
  canAddNote,
  firstName,
  noteCountLabel,
  noteDeleteWasGone,
  noteTime,
  noteTimeLabel,
  sortNotesNewestFirst,
  trimmedNote,
  withNote,
  withoutNote,
} from './applicant-notes';
import {
  APPLICATION_NOTE_MAX_LENGTH,
  type ApplicationNoteView,
} from '../shared/dto/application-note';

// A fake `t` that shows which key and options were used.
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

// Local-time constructors so the tests hold in any TZ the runner uses.
const at = (y: number, mo: number, d: number, h = 12, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).toISOString();
const NOW = new Date(2026, 10, 10, 15, 0); // Tue 10 Nov 2026, 15:00 local

function note(id: string, createdAt: string, body = `note ${id}`): ApplicationNoteView {
  return { id, applicationId: 'a1', body, createdAt, updatedAt: createdAt };
}

describe('noteDeleteWasGone', () => {
  it('treats a 404 (deleted, or a note the reader cannot see) as already gone', () => {
    expect(noteDeleteWasGone({ status: 404, code: 'NOT_FOUND' })).toBe(true);
    expect(noteDeleteWasGone({ status: 403, code: 'PROJECT_PERMISSION_DENIED' })).toBe(false);
    expect(noteDeleteWasGone(new Error('offline'))).toBe(false);
    expect(noteDeleteWasGone(null)).toBe(false);
  });
});

describe('noteCountLabel', () => {
  it('counts notes', () => {
    expect(noteCountLabel(2, t)).toBe('applicantNotes.count:{"count":2}');
    expect(noteCountLabel(1, t)).toBe('applicantNotes.count:{"count":1}');
  });

  it('invites a first note at zero', () => {
    expect(noteCountLabel(0, t)).toBe('applicantNotes.addPrompt');
  });

  it('is null when the server sent no count', () => {
    expect(noteCountLabel(undefined, t)).toBeNull();
    expect(noteCountLabel(null, t)).toBeNull();
  });
});

describe('noteTime', () => {
  it('says just now inside the first minute', () => {
    expect(noteTime(new Date(NOW.getTime() - 30_000).toISOString(), 'en', NOW)).toEqual({
      kind: 'justNow',
    });
  });

  it('shows the time for today, and yesterday by name', () => {
    expect(noteTime(at(2026, 11, 10, 9, 5), 'en', NOW).kind).toBe('today');
    expect(noteTime(at(2026, 11, 9, 9, 5), 'en', NOW).kind).toBe('yesterday');
  });

  it('shows a weekday within the week, then a date', () => {
    expect(noteTime(at(2026, 11, 6), 'en', NOW).kind).toBe('weekday');
    const old = noteTime(at(2026, 10, 1), 'en', NOW);
    expect(old.kind).toBe('date');
  });

  it('keeps Western digits in Arabic', () => {
    const label = noteTimeLabel(at(2026, 10, 1), 'ar', t, NOW);
    expect(label).toMatch(/1/);
    expect(label).not.toMatch(/[٠-٩]/);
  });

  it('copes with garbage', () => {
    expect(noteTime('not a date', 'en', NOW)).toEqual({ kind: 'date', text: '' });
  });
});

describe('noteTimeLabel', () => {
  it('uses the localized words', () => {
    expect(noteTimeLabel(new Date(NOW.getTime() - 1000).toISOString(), 'en', t, NOW)).toBe(
      'applicantNotes.justNow',
    );
    expect(noteTimeLabel(at(2026, 11, 9, 9, 5), 'en', t, NOW)).toMatch(
      /^applicantNotes\.yesterdayAt:/,
    );
    expect(noteTimeLabel(at(2026, 11, 6), 'en', t, NOW)).toMatch(/^applicantNotes\.dayAt:/);
  });
});

describe('canAddNote', () => {
  it('needs something other than spaces', () => {
    expect(canAddNote('', false)).toBe(false);
    expect(canAddNote('   \n ', false)).toBe(false);
    expect(canAddNote(' Great tape ', false)).toBe(true);
  });

  it('is off while saving', () => {
    expect(canAddNote('Great tape', true)).toBe(false);
  });

  it('respects the server limit after trimming', () => {
    expect(canAddNote(`  ${'x'.repeat(APPLICATION_NOTE_MAX_LENGTH)}  `, false)).toBe(true);
    expect(canAddNote('x'.repeat(APPLICATION_NOTE_MAX_LENGTH + 1), false)).toBe(false);
  });

  it('trims what it sends', () => {
    expect(trimmedNote('  hi \n')).toBe('hi');
  });
});

describe('note list order', () => {
  const older = note('n1', at(2026, 11, 9));
  const newer = note('n2', at(2026, 11, 10));

  it('sorts newest first', () => {
    expect(sortNotesNewestFirst([older, newer]).map((n) => n.id)).toEqual(['n2', 'n1']);
  });

  it('breaks a same-time tie by id, like the server', () => {
    const a = note('a', at(2026, 11, 10));
    const b = note('b', at(2026, 11, 10));
    expect(sortNotesNewestFirst([a, b]).map((n) => n.id)).toEqual(['b', 'a']);
  });

  it('puts a new note on top', () => {
    const added = note('n3', at(2026, 11, 10, 14));
    expect(withNote([newer, older], added).map((n) => n.id)).toEqual(['n3', 'n2', 'n1']);
  });

  it('puts an undone delete back where it was', () => {
    const list = withoutNote([newer, older], 'n2');
    expect(list.map((n) => n.id)).toEqual(['n1']);
    expect(withNote(list, newer).map((n) => n.id)).toEqual(['n2', 'n1']);
  });

  it('never duplicates a note', () => {
    expect(withNote([newer, older], newer)).toHaveLength(2);
  });

  it('does not mutate its input', () => {
    const input = [older, newer];
    sortNotesNewestFirst(input);
    withNote(input, note('n9', at(2026, 11, 10, 14)));
    withoutNote(input, 'n1');
    expect(input.map((n) => n.id)).toEqual(['n1', 'n2']);
  });
});

describe('firstName', () => {
  it('takes the first word', () => {
    expect(firstName('Omar  El-Sayed')).toBe('Omar');
    expect(firstName('  سارة منصور ')).toBe('سارة');
  });

  it('stays empty without a name', () => {
    expect(firstName('')).toBe('');
    expect(firstName(undefined)).toBe('');
  });
});
