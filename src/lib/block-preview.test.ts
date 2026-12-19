import {
  BLOCK_PREVIEW_COPY_KEYS,
  BLOCK_PREVIEW_FAILED,
  BLOCK_PREVIEW_LOADING,
  blockPreviewLines,
  readBlockPreview,
  readBlockPreviewError,
} from './block-preview';

const PRODUCER = 'prod_1';
const NOW = new Date('2026-12-18T10:00:00Z');
const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);

const booking = (overrides: Record<string, unknown> = {}) => ({
  bookingId: 'b1',
  projectTitle: 'Summer juice ad',
  roleTitle: 'Lead',
  shootStart: '2027-01-12T09:00:00.000Z',
  shootEnd: '2027-01-12T18:00:00.000Z',
  ...overrides,
});

describe('readBlockPreview', () => {
  it('reads the bookings a block would cancel', () => {
    const state = readBlockPreview({ producerId: PRODUCER, cancelsBookings: [booking()] }, PRODUCER);
    expect(state).toEqual({ status: 'ready', bookings: [booking()] });
  });

  it('reads a missing list as nothing to cancel', () => {
    expect(readBlockPreview({ producerId: PRODUCER }, PRODUCER)).toEqual({ status: 'ready', bookings: [] });
  });

  it('defaults missing shoot dates to null', () => {
    const state = readBlockPreview(
      { producerId: PRODUCER, cancelsBookings: [{ bookingId: 'b1', projectTitle: 'P', roleTitle: 'R' }] },
      PRODUCER,
    );
    expect(state).toEqual({
      status: 'ready',
      bookings: [{ bookingId: 'b1', projectTitle: 'P', roleTitle: 'R', shootStart: null, shootEnd: null }],
    });
  });

  it.each([undefined, null, '', {}, { producerId: PRODUCER, cancelsBookings: 'x' }])(
    'reads the unreadable answer %p as failed',
    (payload) => {
      expect(readBlockPreview(payload, PRODUCER)).toBe(BLOCK_PREVIEW_FAILED);
    },
  );

  it('keeps the other bookings when one title is missing', () => {
    const state = readBlockPreview(
      { producerId: PRODUCER, cancelsBookings: [booking({ projectTitle: null }), booking({ bookingId: 'b2' })] },
      PRODUCER,
    );
    expect(state).toEqual({
      status: 'ready',
      bookings: [booking({ projectTitle: '' }), booking({ bookingId: 'b2' })],
    });
  });

  it('never shows another producer’s answer', () => {
    expect(readBlockPreview({ producerId: 'other', cancelsBookings: [] }, PRODUCER)).toBe(BLOCK_PREVIEW_FAILED);
  });
});

describe('readBlockPreviewError', () => {
  it('reads a 404 (an older backend) as nothing to cancel, so past bookings stay', () => {
    const state = readBlockPreviewError({ status: 404, code: 'NOT_FOUND' });
    expect(state).toEqual({ status: 'ready', bookings: [] });
    expect(blockPreviewLines(state, 'en', NOW)).toEqual([{ key: BLOCK_PREVIEW_COPY_KEYS.none }]);
  });

  it.each([{ status: 500 }, { status: 403 }, new Error('network'), null, undefined])(
    'gives the general warning for %p',
    (err) => {
      expect(readBlockPreviewError(err)).toBe(BLOCK_PREVIEW_FAILED);
    },
  );
});

describe('blockPreviewLines', () => {
  it('shows a neutral line while loading, never the "bookings stay" copy', () => {
    expect(blockPreviewLines(BLOCK_PREVIEW_LOADING, 'en', NOW)).toEqual([{ key: BLOCK_PREVIEW_COPY_KEYS.checking }]);
  });

  it('gives the general warning when the preview failed', () => {
    expect(blockPreviewLines(BLOCK_PREVIEW_FAILED, 'en', NOW)).toEqual([{ key: BLOCK_PREVIEW_COPY_KEYS.unknown }]);
  });

  it('says past bookings stay when nothing would be cancelled', () => {
    expect(blockPreviewLines({ status: 'ready', bookings: [] }, 'en', NOW)).toEqual([
      { key: BLOCK_PREVIEW_COPY_KEYS.none },
    ]);
  });

  it('names the one booking, its role, project and shoot day', () => {
    const [line, ...rest] = blockPreviewLines({ status: 'ready', bookings: [booking()] }, 'en', NOW);
    expect(rest).toEqual([]);
    expect(line.key).toBe(BLOCK_PREVIEW_COPY_KEYS.one);
    expect(line.options?.role).toBe(`${FSI}Lead${PDI}`);
    expect(line.options?.project).toBe(`${FSI}Summer juice ad${PDI}`);
    expect(String(line.options?.date)).toContain('12');
    expect(String(line.options?.date)).toContain('Jan');
  });

  it('leaves the date out when the shoot has none', () => {
    const [line] = blockPreviewLines(
      { status: 'ready', bookings: [booking({ shootStart: null, shootEnd: null })] },
      'en',
      NOW,
    );
    expect(line.key).toBe(BLOCK_PREVIEW_COPY_KEYS.oneNoDate);
    expect(line.options).not.toHaveProperty('date');
  });

  it('counts several bookings, then lists each one under it', () => {
    const lines = blockPreviewLines(
      {
        status: 'ready',
        bookings: [booking(), booking({ bookingId: 'b2', roleTitle: 'Extra', shootStart: null, shootEnd: null })],
      },
      'en',
      NOW,
    );
    expect(lines.map((line) => [line.key, line.nested === true])).toEqual([
      [BLOCK_PREVIEW_COPY_KEYS.many, false],
      [BLOCK_PREVIEW_COPY_KEYS.item, true],
      [BLOCK_PREVIEW_COPY_KEYS.itemNoDate, true],
    ]);
    expect(lines[0].options).toEqual({ count: 2 });
    expect(lines[2].options?.role).toBe(`${FSI}Extra${PDI}`);
  });
});
