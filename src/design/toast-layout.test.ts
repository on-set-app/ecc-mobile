import { TOAST_HOST_GAP, enqueueToast, toastHostBottom, type QueuedToast } from './toast-layout';

const toast = (id: string, severity: QueuedToast['severity']): QueuedToast => ({ id, severity });

describe('enqueueToast', () => {
  it('puts the newest first', () => {
    const { queue } = enqueueToast([toast('a', 'success')], toast('b', 'info'), 5);
    expect(queue.map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('keeps one error toast at a time: a new error replaces the old one', () => {
    const old = toast('a', 'error');
    const { queue, dropped } = enqueueToast([toast('s', 'success'), old], toast('b', 'error'), 5);
    expect(queue.map((x) => x.id)).toEqual(['b', 's']);
    expect(dropped).toEqual([old]);
  });

  it('leaves errors alone when the newcomer is not an error', () => {
    const { queue } = enqueueToast([toast('a', 'error')], toast('b', 'success'), 5);
    expect(queue.map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('replaces a toast with the same id without reporting it dropped', () => {
    const { queue, dropped } = enqueueToast([toast('a', 'info')], toast('a', 'info'), 5);
    expect(queue.map((x) => x.id)).toEqual(['a']);
    expect(dropped).toEqual([]);
  });

  it('evicts the oldest beyond the cap', () => {
    const { queue, dropped } = enqueueToast(
      [toast('b', 'info'), toast('a', 'info')],
      toast('c', 'info'),
      2,
    );
    expect(queue.map((x) => x.id)).toEqual(['c', 'b']);
    expect(dropped.map((x) => x.id)).toEqual(['a']);
  });
});

describe('toastHostBottom', () => {
  it('sits on the safe area when the screen has no bottom bar', () => {
    expect(toastHostBottom({ keyboard: 0, safeBottom: 34, bottomBar: 0 })).toBe(34 + TOAST_HOST_GAP);
  });

  it('lifts above a bottom button bar so it never covers the primary action', () => {
    expect(toastHostBottom({ keyboard: 0, safeBottom: 34, bottomBar: 110 })).toBe(
      110 + TOAST_HOST_GAP,
    );
  });

  it('rides above the keyboard, plus the bar the keyboard pushed up', () => {
    // The bar has dropped its 34pt inset while the keyboard is up: 76 tall.
    expect(toastHostBottom({ keyboard: 300, safeBottom: 34, bottomBar: 76 })).toBe(
      300 + 76 + TOAST_HOST_GAP,
    );
    expect(toastHostBottom({ keyboard: 300, safeBottom: 34, bottomBar: 0 })).toBe(
      300 + TOAST_HOST_GAP,
    );
  });
});
