import {
  EMPTY_TAPE_DRAFT,
  clearTapeDrafts,
  getTapeDraft,
  initialTapeDraft,
  markTapeDraftSent,
  saveTapeDraft,
} from './tape-draft-store';

const draft = { instructions: 'Read scene 4', sides: 'INT. CAFE', duePreset: 'due3' } as const;
const U = 'producer-1';

beforeEach(() => clearTapeDrafts());

describe('tape draft store', () => {
  it('opens empty when nothing is known', () => {
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a1' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it('restores an unsent draft for the same application only', () => {
    saveTapeDraft(U, 'a1', draft);
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a1' })).toEqual(draft);
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a2' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it('forgets a draft saved blank', () => {
    saveTapeDraft(U, 'a1', draft);
    saveTapeDraft(U, 'a1', EMPTY_TAPE_DRAFT);
    expect(getTapeDraft(U, 'a1')).toBeNull();
  });

  it('clears the draft on a successful send', () => {
    saveTapeDraft(U, 'a1', draft);
    markTapeDraftSent(U, 'a1', draft, 'r1');
    expect(getTapeDraft(U, 'a1')).toBeNull();
  });

  it('prefers the draft over the previous request on the application', () => {
    saveTapeDraft(U, 'a1', draft);
    const result = initialTapeDraft({
      ownerId: U,
      applicationId: 'a1',
      previousOnApplication: { instructions: 'old brief', sides: null },
    });
    expect(result).toEqual(draft);
  });

  it('prefills from the previous request on the application, resetting the due preset', () => {
    const result = initialTapeDraft({
      ownerId: U,
      applicationId: 'a1',
      previousOnApplication: { instructions: 'old brief', sides: null },
    });
    expect(result).toEqual({ instructions: 'old brief', sides: '', duePreset: 'dueNone' });
  });

  it('prefills the next applicant on the same role from the last sent brief', () => {
    markTapeDraftSent(U, 'a1', draft, 'r1');
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a2', roleId: 'r1' })).toEqual({
      ...draft,
      duePreset: 'dueNone',
    });
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a3', roleId: 'r2' })).toEqual(
      EMPTY_TAPE_DRAFT,
    );
  });

  it('does not let callers mutate a stored draft', () => {
    const mutable = { instructions: 'x', sides: '', duePreset: 'dueNone' as const };
    saveTapeDraft(U, 'a1', mutable);
    mutable.instructions = 'changed';
    expect(getTapeDraft(U, 'a1')?.instructions).toBe('x');
  });
});

describe('tape draft store — account boundaries', () => {
  const OTHER = 'producer-2';

  it("never hands one producer another producer's unsent draft", () => {
    saveTapeDraft(U, 'a1', draft);
    expect(getTapeDraft(OTHER, 'a1')).toBeNull();
    expect(initialTapeDraft({ ownerId: OTHER, applicationId: 'a1' })).toEqual(EMPTY_TAPE_DRAFT);
  });

  it("never prefills from another producer's last sent brief on the role", () => {
    markTapeDraftSent(U, 'a1', draft, 'r1');
    expect(initialTapeDraft({ ownerId: OTHER, applicationId: 'a2', roleId: 'r1' })).toEqual(
      EMPTY_TAPE_DRAFT,
    );
  });

  it('remembers nothing without an owner', () => {
    saveTapeDraft(null, 'a1', draft);
    markTapeDraftSent(null, 'a1', draft, 'r1');
    expect(getTapeDraft(null, 'a1')).toBeNull();
    expect(initialTapeDraft({ ownerId: null, applicationId: 'a2', roleId: 'r1' })).toEqual(
      EMPTY_TAPE_DRAFT,
    );
  });

  it('clearTapeDrafts (sign-out) forgets drafts and sent briefs', () => {
    saveTapeDraft(U, 'a1', draft);
    markTapeDraftSent(U, 'a2', draft, 'r1');
    clearTapeDrafts();
    expect(getTapeDraft(U, 'a1')).toBeNull();
    expect(initialTapeDraft({ ownerId: U, applicationId: 'a3', roleId: 'r1' })).toEqual(
      EMPTY_TAPE_DRAFT,
    );
  });
});
