import {
  createReadGuard,
  promptAnswer,
  promptsToShow,
  reconcileResolved,
} from './talent-prompt-sync';

describe('promptsToShow', () => {
  const profile = {
    pendingPrompts: ['MODELING_KIND', 'VOICE_ACTING_BACK'],
    categories: ['MODEL'],
  };

  it('shows the server list when nothing was settled locally', () => {
    expect(promptsToShow(profile, new Set())).toEqual(['MODELING_KIND', 'VOICE_ACTING_BACK']);
  });

  it('keeps a prompt answered or dismissed this session hidden, even if a snapshot lists it', () => {
    expect(promptsToShow(profile, new Set(['VOICE_ACTING_BACK'] as const))).toEqual([
      'MODELING_KIND',
    ]);
  });

  it('shows nothing on a pre-set-3 server', () => {
    expect(promptsToShow({ categories: ['MODEL'] }, new Set())).toEqual([]);
  });
});

describe('reconcileResolved', () => {
  it('forgets a settled prompt once a read shows the server dropped it', () => {
    const resolved = new Set(['MODELING_KIND', 'VOICE_ACTING_BACK'] as const);
    const next = reconcileResolved(resolved, { pendingPrompts: ['VOICE_ACTING_BACK'] });
    expect([...next]).toEqual(['VOICE_ACTING_BACK']);
  });

  it('returns the same set when nothing changed', () => {
    const resolved = new Set(['MODELING_KIND'] as const);
    expect(reconcileResolved(resolved, { pendingPrompts: ['MODELING_KIND'] })).toBe(resolved);
  });

  it('forgets everything against a server that sends no list', () => {
    expect(reconcileResolved(new Set(['MODELING_KIND'] as const), {}).size).toBe(0);
  });
});

describe('promptAnswer', () => {
  it('builds the modeling answer from the newest categories', () => {
    // VOICE_OVER was just added by the other card: the answer keeps it.
    expect(
      promptAnswer('MODELING_KIND', ['ACTOR', 'MODEL', 'VOICE_OVER'], ['BEAUTY_MODEL']),
    ).toEqual(['ACTOR', 'BEAUTY_MODEL', 'VOICE_OVER']);
  });

  it('builds the voice answer from the newest categories', () => {
    expect(promptAnswer('VOICE_ACTING_BACK', ['ACTOR', 'FASHION_MODEL'], [])).toEqual([
      'ACTOR',
      'FASHION_MODEL',
      'VOICE_OVER',
    ]);
  });

  it('refuses a modeling answer with nothing chosen', () => {
    expect(promptAnswer('MODELING_KIND', ['MODEL'], [])).toBeNull();
  });
});

describe('createReadGuard', () => {
  it('drops a read that started before the last successful write', () => {
    const guard = createReadGuard();
    const before = guard.beginRead();
    guard.noteWrite();
    const after = guard.beginRead();
    expect(guard.isFresh(before)).toBe(false);
    expect(guard.isFresh(after)).toBe(true);
  });

  it('keeps every read while nothing was written', () => {
    const guard = createReadGuard();
    expect(guard.isFresh(guard.beginRead())).toBe(true);
  });

  it('drops a read that started while a write was in flight', () => {
    const guard = createReadGuard();
    // The write is sent, a focus refetch starts, then the write succeeds.
    const during = guard.beginRead();
    guard.noteWrite();
    expect(guard.isFresh(during)).toBe(false);
  });
});
