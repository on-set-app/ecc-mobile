import {
  EMPTY_TAPE_DRAFT,
  getTapeDraft,
  initialTapeDraft,
  markTapeDraftSent,
  resetTapeDraftStore,
  saveTapeDraft,
} from './tape-draft-store';

const draft = { instructions: 'Read scene 4', sides: 'INT. CAFE', duePreset: 'due3' } as const;

beforeEach(() => resetTapeDraftStore());

describe('tape draft store', () => {
  it('opens empty when nothing is known', () => {
    expect(initialTapeDraft({ applicationId: 'a1' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it('restores an unsent draft for the same application only', () => {
    saveTapeDraft('a1', draft);
    expect(initialTapeDraft({ applicationId: 'a1' })).toEqual(draft);
    expect(initialTapeDraft({ applicationId: 'a2' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it('forgets a draft saved blank', () => {
    saveTapeDraft('a1', draft);
    saveTapeDraft('a1', EMPTY_TAPE_DRAFT);
    expect(getTapeDraft('a1')).toBeNull();
  });

  it('clears the draft on a successful send', () => {
    saveTapeDraft('a1', draft);
    markTapeDraftSent('a1', draft, 'r1');
    expect(getTapeDraft('a1')).toBeNull();
  });

  it('prefers the draft over the previous request on the application', () => {
    saveTapeDraft('a1', draft);
    const result = initialTapeDraft({
      applicationId: 'a1',
      previousOnApplication: { instructions: 'old brief', sides: null },
    });
    expect(result).toEqual(draft);
  });

  it('prefills from the previous request on the application, resetting the due preset', () => {
    const result = initialTapeDraft({
      applicationId: 'a1',
      previousOnApplication: { instructions: 'old brief', sides: null },
    });
    expect(result).toEqual({ instructions: 'old brief', sides: '', duePreset: 'dueNone' });
  });

  it('prefills the next applicant on the same role from the last sent brief', () => {
    markTapeDraftSent('a1', draft, 'r1');
    expect(initialTapeDraft({ applicationId: 'a2', roleId: 'r1' })).toEqual({
      ...draft,
      duePreset: 'dueNone',
    });
    expect(initialTapeDraft({ applicationId: 'a3', roleId: 'r2' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it('does not let callers mutate a stored draft', () => {
    const mutable = { instructions: 'x', sides: '', duePreset: 'dueNone' as const };
    saveTapeDraft('a1', mutable);
    mutable.instructions = 'changed';
    expect(getTapeDraft('a1')?.instructions).toBe('x');
  });
});
