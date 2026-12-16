import { collectPages, type CursorPage } from './collect-pages';

function pager(pages: number[][]) {
  const calls: (string | undefined)[] = [];
  const fetchPage = async (cursor: string | undefined): Promise<CursorPage<number>> => {
    calls.push(cursor);
    const index = cursor ? Number(cursor) : 0;
    return {
      items: pages[index],
      nextCursor: index + 1 < pages.length ? String(index + 1) : null,
    };
  };
  return { fetchPage, calls };
}

describe('collectPages', () => {
  it('reads to the end within the cap and says the list is whole', async () => {
    const { fetchPage, calls } = pager([[1, 2], [3]]);
    await expect(collectPages(fetchPage, 5)).resolves.toEqual({ items: [1, 2, 3], complete: true });
    expect(calls).toEqual([undefined, '1']);
  });

  it('stops at the cap and says the list may be longer', async () => {
    const { fetchPage, calls } = pager([[1], [2], [3], [4]]);
    await expect(collectPages(fetchPage, 2)).resolves.toEqual({ items: [1, 2], complete: false });
    expect(calls).toHaveLength(2);
  });

  it('stops early when the caller has what it needs', async () => {
    const { fetchPage, calls } = pager([[1], [2], [3]]);
    const result = await collectPages(fetchPage, 5, (page) => page.includes(2));
    expect(result).toEqual({ items: [1, 2], complete: false });
    expect(calls).toHaveLength(2);
  });

  it('a single last page is complete even with a stop rule', async () => {
    const { fetchPage } = pager([[1]]);
    await expect(collectPages(fetchPage, 3, () => true)).resolves.toEqual({
      items: [1],
      complete: true,
    });
  });

  it('passes failures through', async () => {
    await expect(
      collectPages(() => Promise.reject(new Error('down')), 3),
    ).rejects.toThrow('down');
  });
});
