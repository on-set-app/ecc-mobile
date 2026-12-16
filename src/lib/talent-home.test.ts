import type { DiscoverRoleView } from '../shared/dto/discovery';
import type { TapeRequestView } from '../shared/dto/tape-request';

import {
  homeRoleSuggestions,
  isTalentHomeEmpty,
  nextTapeDue,
  showTapesRequestedRow,
  tapeIsOverdue,
} from './talent-home';

const NOW = new Date('2026-12-16T10:00:00.000Z');

function tape(over: Partial<TapeRequestView>): TapeRequestView {
  return {
    id: 't',
    applicationId: 'a',
    talentId: 'tal',
    producerId: 'p',
    status: 'REQUESTED',
    instructions: '',
    sides: null,
    dueAt: null,
    expiresAt: null,
    role: null,
    producer: null,
    talent: null,
    ...over,
  } as TapeRequestView;
}

function role(over: Partial<DiscoverRoleView> & { shootEnd?: string | null }): DiscoverRoleView {
  const { shootEnd = null, ...rest } = over;
  return {
    id: 'r',
    myApplicationStatus: null,
    closedAt: null,
    project: { shootEnd } as DiscoverRoleView['project'],
    ...rest,
  } as DiscoverRoleView;
}

describe('nextTapeDue', () => {
  it('picks the open request with the nearest deadline', () => {
    const due = nextTapeDue(
      [
        tape({ id: 'late', dueAt: '2026-12-20T10:00:00.000Z' }),
        tape({ id: 'soon', dueAt: '2026-12-18T10:00:00.000Z' }),
        tape({ id: 'none' }),
      ],
      NOW,
    );
    expect(due?.id).toBe('soon');
  });

  it('ignores sent, declined and cancelled requests', () => {
    expect(
      nextTapeDue(
        [
          tape({ status: 'SUBMITTED', dueAt: '2026-12-18T10:00:00.000Z' }),
          tape({ status: 'DECLINED', dueAt: '2026-12-18T10:00:00.000Z' }),
          tape({ status: 'CANCELLED', dueAt: '2026-12-18T10:00:00.000Z' }),
        ],
        NOW,
      ),
    ).toBeNull();
  });

  it('keeps an overdue request unless it has expired', () => {
    const overdue = tape({ id: 'overdue', dueAt: '2026-12-15T10:00:00.000Z' });
    expect(nextTapeDue([overdue], NOW)?.id).toBe('overdue');
    expect(
      nextTapeDue([{ ...overdue, expiresAt: '2026-12-16T09:00:00.000Z' }], NOW),
    ).toBeNull();
  });

  it('is null for requests with no deadline', () => {
    expect(nextTapeDue([tape({})], NOW)).toBeNull();
  });
});

describe('homeRoleSuggestions', () => {
  it('drops applied, closed and finished roles and keeps feed order', () => {
    const picked = homeRoleSuggestions([
      role({ id: '1' }),
      role({ id: 'applied', myApplicationStatus: 'SUBMITTED' }),
      role({ id: 'closed', closedAt: '2026-12-01T00:00:00.000Z' }),
      role({ id: 'ended', shootEnd: '2020-01-01T00:00:00.000Z' }),
      role({ id: '2' }),
    ]);
    expect(picked.map((r) => r.id)).toEqual(['1', '2']);
  });

  it('caps the list', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => role({ id }));
    expect(homeRoleSuggestions(many)).toHaveLength(3);
    expect(homeRoleSuggestions(many, 2)).toHaveLength(2);
  });
});

describe('isTalentHomeEmpty', () => {
  const none = {
    offers: 0,
    nextShoot: false,
    tapeDue: false,
    invitations: 0,
    nextDeadline: false,
    roles: 0,
  };
  it('is true only when every section is empty', () => {
    expect(isTalentHomeEmpty(none)).toBe(true);
    expect(isTalentHomeEmpty({ ...none, roles: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, tapeDue: true })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, offers: 2 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, prompts: 1 })).toBe(false);
    expect(isTalentHomeEmpty({ ...none, prompts: 0 })).toBe(true);
  });
});

describe('tapeIsOverdue', () => {
  it('is true once the deadline has passed', () => {
    expect(tapeIsOverdue(tape({ dueAt: '2026-12-15T10:00:00.000Z' }), NOW)).toBe(true);
    expect(tapeIsOverdue(tape({ dueAt: '2026-12-17T10:00:00.000Z' }), NOW)).toBe(false);
    expect(tapeIsOverdue(tape({}), NOW)).toBe(false);
  });
});

describe('showTapesRequestedRow', () => {
  it('shows the row alone for any requested tape', () => {
    expect(showTapesRequestedRow(0, false)).toBe(false);
    expect(showTapesRequestedRow(1, false)).toBe(true);
  });
  it('keeps it beside the Tape due card only when more than one is waiting', () => {
    expect(showTapesRequestedRow(1, true)).toBe(false);
    expect(showTapesRequestedRow(2, true)).toBe(true);
  });
});
