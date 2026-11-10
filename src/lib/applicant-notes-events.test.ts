import { onNoteCountChanged, publishNoteCount } from './applicant-notes-events';

describe('applicant-notes-events', () => {
  it('delivers counts to subscribers until they unsubscribe', () => {
    const seen: [string, number][] = [];
    const off = onNoteCountChanged((id, count) => seen.push([id, count]));

    publishNoteCount('a1', 2);
    off();
    publishNoteCount('a1', 3);

    expect(seen).toEqual([['a1', 2]]);
  });

  it('never reports a negative count', () => {
    const seen: number[] = [];
    const off = onNoteCountChanged((_, count) => seen.push(count));
    publishNoteCount('a1', -1);
    off();
    expect(seen).toEqual([0]);
  });
});
