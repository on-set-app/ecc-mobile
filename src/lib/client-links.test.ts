import {
  activeLinkCount,
  activeMetaLine,
  canCreateLink,
  clientLinkErrorMessage,
  createdToastMessage,
  isEntryVisible,
  shouldRefetchPeople,
  visibleEntryCount,
  defaultLinkName,
  defaultPeople,
  displayUrl,
  effectiveStatus,
  expiresLine,
  extendPatch,
  hasUnseenPicks,
  inactiveAction,
  inactiveSubtitle,
  linkDetailLine,
  moveChecked,
  canMoveChecked,
  orderedPicks,
  parseSeenMap,
  partitionLinks,
  peopleCountLabel,
  picksSummary,
  positionOf,
  projectRowSubtitle,
  rolesForLinks,
  selectedIds,
  shareMessage,
  statusLine,
  submittedLabel,
  togglePerson,
  unseenPickLinks,
  weekdayDay,
  withSeen,
  type PickPerson,
} from './client-links';
import { formatDayYear, formatTime } from './date-format';
import type { ApplicationView } from '../shared/dto/application';
import {
  CLIENT_LINK_MAX_ENTRIES,
  CLIENT_LINK_NAME_MAX,
  type ClientLinkPickView,
  type ClientLinkView,
} from '../shared/dto/client-link';
import type { RoleView } from '../shared/dto/project';

// A fake `t` that shows which key and options were used.
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

// Local-time constructors so the tests hold in any TZ the runner uses.
const at = (y: number, mo: number, d: number, h = 12, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).toISOString();
const NOW = new Date(2026, 10, 10, 15, 0); // Tue 10 Nov 2026, 15:00 local

function link(overrides: Partial<ClientLinkView> = {}): ClientLinkView {
  return {
    id: 'l1',
    projectId: 'p1',
    roleId: 'r1',
    roleTitle: 'Lead',
    name: 'Director cut',
    url: 'https://api.on-set.app/p/l1.sig',
    status: 'ACTIVE',
    expiresAt: at(2026, 11, 15, 18),
    includePhotos: true,
    includeTapes: true,
    includeNotes: false,
    pin: null,
    entryCount: 2,
    viewCount: 14,
    lastViewedAt: null,
    latestSubmissionAt: null,
    createdAt: at(2026, 11, 8),
    ...overrides,
  };
}

function app(id: string, name = `Talent ${id}`): ApplicationView {
  return {
    id,
    roleId: 'r1',
    talentId: `t-${id}`,
    status: 'SHORTLISTED',
    note: null,
    selectedMediaIds: [],
    createdAt: at(2026, 11, 1),
    updatedAt: at(2026, 11, 1),
    talent: {
      id: `t-${id}`,
      displayName: name,
      primaryPhotoUrl: null,
      city: 'Cairo',
      governorate: 'CAIRO',
      ageYears: 28,
      gender: null,
      categories: [],
      highlightSkills: [],
      isMinor: false,
      verifiedAt: null,
    },
    role: null,
    activeBookingId: null,
    hasTape: false,
    skillMatch: null,
  };
}

function person(id: string, checked = true): PickPerson {
  return { applicationId: id, name: id, folder: 'shortlist', checked };
}

describe('effectiveStatus / partitionLinks', () => {
  it('keeps the server status for a live link', () => {
    expect(effectiveStatus(link(), NOW)).toBe('ACTIVE');
  });

  it('reads EXPIRED once an active link passes its expiry', () => {
    expect(effectiveStatus(link({ expiresAt: at(2026, 11, 10, 14) }), NOW)).toBe('EXPIRED');
  });

  it('keeps OFF even after expiry', () => {
    expect(effectiveStatus(link({ status: 'OFF', expiresAt: at(2026, 11, 1) }), NOW)).toBe('OFF');
  });

  it('splits active from the rest in server order', () => {
    const links = [
      link({ id: 'a' }),
      link({ id: 'b', status: 'OFF' }),
      link({ id: 'c' }),
      link({ id: 'd', status: 'EXPIRED', expiresAt: at(2026, 11, 1) }),
    ];
    const { active, inactive } = partitionLinks(links, NOW);
    expect(active.map((l) => l.id)).toEqual(['a', 'c']);
    expect(inactive.map((l) => l.id)).toEqual(['b', 'd']);
    expect(activeLinkCount(links, NOW)).toBe(2);
  });
});

describe('projectRowSubtitle', () => {
  it('counts active links', () => {
    expect(projectRowSubtitle([link(), link({ status: 'OFF' })], t, NOW)).toBe(
      'clientLinks.row.active:{"count":1}',
    );
  });

  it('invites sharing when there are none or the list is unknown', () => {
    expect(projectRowSubtitle([], t, NOW)).toBe('clientLinks.row.prompt');
    expect(projectRowSubtitle(null, t, NOW)).toBe('clientLinks.row.prompt');
    expect(projectRowSubtitle([link({ status: 'OFF' })], t, NOW)).toBe('clientLinks.row.prompt');
  });
});

describe('expiry copy (local time)', () => {
  it('names the weekday and day beyond 48 hours', () => {
    const iso = at(2026, 11, 15, 18);
    expect(expiresLine(iso, 'en', t, NOW)).toBe(
      `clientLinks.expires.on:${JSON.stringify({ date: weekdayDay(iso, 'en') })}`,
    );
    expect(weekdayDay(iso, 'en')).toMatch(/Sun/);
  });

  it('says today or tomorrow with the time inside 48 hours', () => {
    const today = at(2026, 11, 10, 18);
    const tomorrow = at(2026, 11, 11, 9);
    expect(expiresLine(today, 'en', t, NOW)).toBe(
      `clientLinks.expires.today:${JSON.stringify({ time: formatTime(today, 'en') })}`,
    );
    expect(expiresLine(tomorrow, 'en', t, NOW)).toBe(
      `clientLinks.expires.tomorrow:${JSON.stringify({ time: formatTime(tomorrow, 'en') })}`,
    );
  });

  it('adds the view count on an active card', () => {
    expect(activeMetaLine(link(), 'en', t, NOW)).toMatch(/ · clientLinks\.views:\{"count":14\}$/);
  });

  it('is empty for an unreadable date', () => {
    expect(expiresLine('nope', 'en', t, NOW)).toBe('');
  });
});

describe('inactive links', () => {
  it('turns an off, unexpired link back on', () => {
    const off = link({ status: 'OFF' });
    expect(inactiveAction(off, NOW)).toBe('turnOn');
    expect(inactiveSubtitle(off, 'en', t, NOW)).toBe(
      'clientLinks.status.offLine · clientLinks.inactive.tapToTurnOn',
    );
  });

  it('extends an expired link, naming the day it expired', () => {
    const expired = link({ status: 'EXPIRED', expiresAt: at(2026, 10, 28) });
    expect(inactiveAction(expired, NOW)).toBe('extend');
    expect(inactiveSubtitle(expired, 'en', t, NOW)).toBe(
      `clientLinks.status.expiredOn:${JSON.stringify({
        date: formatDayYear(expired.expiresAt, 'en', NOW),
      })} · clientLinks.inactive.tapToExtend`,
    );
    expect(extendPatch(expired)).toEqual({ extendByDays: 7 });
  });

  it('turns an off and expired link back on when extending it', () => {
    const both = link({ status: 'OFF', expiresAt: at(2026, 10, 28) });
    expect(inactiveAction(both, NOW)).toBe('extend');
    expect(extendPatch(both)).toEqual({ extendByDays: 7, disabled: false });
  });

  it('gives every state one status line', () => {
    expect(statusLine(link(), 'en', t, NOW)).toContain('clientLinks.expires.on');
    expect(statusLine(link({ status: 'OFF' }), 'en', t, NOW)).toBe(
      'clientLinks.status.offLine · clientLinks.views:{"count":14}',
    );
  });
});

describe('labels', () => {
  it('writes the card detail line', () => {
    expect(linkDetailLine(link(), t)).toBe('Lead · clientLinks.people:{"count":2}');
    expect(linkDetailLine({ ...link(), visibleEntryCount: 1 }, t)).toBe('Lead · clientLinks.people:{"count":1}');
    expect(peopleCountLabel(3, t)).toBe('clientLinks.people:{"count":3}');
  });

  it('drops the scheme for display only', () => {
    expect(displayUrl('https://api.on-set.app/p/x.y')).toBe('api.on-set.app/p/x.y');
    expect(displayUrl('http://localhost:3000/p/x.y')).toBe('localhost:3000/p/x.y');
  });

  it('shares a sentence and the full URL', () => {
    expect(shareMessage(link(), t)).toBe(
      'clientLinks.shareMessage:{"role":"Lead","url":"https://api.on-set.app/p/l1.sig"}',
    );
  });

  it('names the link limits and leaves other codes to the shared copy', () => {
    expect(clientLinkErrorMessage('CLIENT_LINK_LIMIT', t)).toBe('clientLinks.limitReached');
    expect(clientLinkErrorMessage('CLIENT_LINK_ENTRY_LIMIT', t)).toBe(
      `clientLinks.new.entryLimit:{"count":${CLIENT_LINK_MAX_ENTRIES}}`,
    );
    expect(clientLinkErrorMessage('CLIENT_LINK_PROJECT_NOT_LIVE', t)).toBe(
      'clientLinks.errors.projectNotLive',
    );
    expect(clientLinkErrorMessage('CLIENT_LINK_APPLICATIONS_INVALID', t)).toBe(
      'clientLinks.errors.applicationsInvalid',
    );
    expect(clientLinkErrorMessage('NOT_FOUND', t)).toBeNull();
    expect(clientLinkErrorMessage(undefined, t)).toBeNull();
  });

  it('refetches people only after an invalid-applications refusal', () => {
    expect(shouldRefetchPeople('CLIENT_LINK_APPLICATIONS_INVALID')).toBe(true);
    expect(shouldRefetchPeople('CLIENT_LINK_LIMIT')).toBe(false);
    expect(shouldRefetchPeople(undefined)).toBe(false);
  });

  it('names the PIN in the created toast, never in the share message', () => {
    expect(createdToastMessage({ pin: '4821' }, t)).toBe('clientLinks.new.createdWithPin:{"pin":"4821"}');
    expect(createdToastMessage({ pin: null }, t)).toBe('clientLinks.new.created');
    expect(shareMessage(link({ pin: '4821' }), t)).not.toContain('4821');
  });

  it('counts only the people the client page shows', () => {
    const entries = [{ visibleToClient: true }, { visibleToClient: false }, {}];
    expect(visibleEntryCount(entries)).toBe(2);
    expect(isEntryVisible({})).toBe(true);
    expect(isEntryVisible({ visibleToClient: false })).toBe(false);
  });

  it('cuts the default name to the limit', () => {
    const long = 'x'.repeat(100);
    const name = defaultLinkName(long, (_k, o) => `${String(o?.role)} shortlist`);
    expect(name.length).toBe(CLIENT_LINK_NAME_MAX);
  });

  it('says when picks arrived', () => {
    const today = at(2026, 11, 10, 11, 20);
    expect(submittedLabel(today, 'en', t, NOW)).toBe(
      `clientLinks.time.today:${JSON.stringify({ time: formatTime(today, 'en') })}`,
    );
    expect(submittedLabel(at(2026, 11, 9, 11), 'en', t, NOW)).toContain('clientLinks.time.yesterday');
    expect(submittedLabel(at(2026, 11, 2, 11), 'en', t, NOW)).toContain('clientLinks.time.onDay');
  });
});

describe('picks seen on this device', () => {
  const withPicks = link({ id: 'l1', latestSubmissionAt: at(2026, 11, 10, 11) });

  it('is unseen until marked, and again after a newer submission', () => {
    expect(hasUnseenPicks(withPicks, {})).toBe(true);
    const seen = withSeen({}, 'l1', at(2026, 11, 10, 11));
    expect(hasUnseenPicks(withPicks, seen)).toBe(false);
    expect(hasUnseenPicks({ ...withPicks, latestSubmissionAt: at(2026, 11, 10, 12) }, seen)).toBe(true);
  });

  it('never flags a link without picks', () => {
    expect(hasUnseenPicks(link(), {})).toBe(false);
  });

  it('lists unseen links newest first', () => {
    const older = link({ id: 'a', latestSubmissionAt: at(2026, 11, 9) });
    const newer = link({ id: 'b', latestSubmissionAt: at(2026, 11, 10) });
    expect(unseenPickLinks([older, link({ id: 'c' }), newer], {}).map((l) => l.id)).toEqual([
      'b',
      'a',
    ]);
  });

  it('keeps only the newest stamps past the cap, without touching the input', () => {
    const start = { a: at(2026, 11, 1), b: at(2026, 11, 2) };
    const next = withSeen(start, 'c', at(2026, 11, 3), 2);
    expect(Object.keys(next).sort()).toEqual(['b', 'c']);
    expect(start).toEqual({ a: at(2026, 11, 1), b: at(2026, 11, 2) });
  });

  it('reads a stored map defensively', () => {
    expect(parseSeenMap(null)).toEqual({});
    expect(parseSeenMap('not json')).toEqual({});
    expect(parseSeenMap('[1,2]')).toEqual({});
    expect(parseSeenMap('{"a":"2026-11-10T00:00:00.000Z","b":3}')).toEqual({
      a: '2026-11-10T00:00:00.000Z',
    });
  });
});

describe('orderedPicks / picksSummary', () => {
  const pick = (id: string, favourite: boolean, comment?: string | null): ClientLinkPickView => ({
    applicationId: id,
    talentName: id,
    favourite,
    comment,
  });

  it('puts favourites first and drops people with nothing said', () => {
    const picks = [pick('a', false, 'Too young'), pick('b', true), pick('c', false), pick('d', true, 'Yes')];
    expect(orderedPicks(picks).map((p) => p.applicationId)).toEqual(['b', 'd', 'a']);
  });

  it('counts favourites and comments', () => {
    expect(picksSummary([pick('a', true, 'x'), pick('b', true), pick('c', false, ' ')], t)).toBe(
      'clientLinks.picks.favourites:{"count":2} · clientLinks.picks.comments:{"count":1}',
    );
    expect(picksSummary([pick('a', false)], t)).toBe('clientLinks.picks.noFavourites');
  });
});

describe('create sheet people', () => {
  it('checks the shortlist in order and lists the rest unchecked, once each', () => {
    const people = defaultPeople([app('s1'), app('s2')], [app('o1'), app('s2')]);
    expect(people.map((p) => [p.applicationId, p.folder, p.checked])).toEqual([
      ['s1', 'shortlist', true],
      ['s2', 'shortlist', true],
      ['o1', 'to_review', false],
    ]);
    expect(people[0].name).toBe('Talent s1');
  });

  it('pre-checks no more than the per-link cap', () => {
    const shortlist = Array.from({ length: CLIENT_LINK_MAX_ENTRIES + 2 }, (_, i) => app(`s${i}`));
    const people = defaultPeople(shortlist, []);
    expect(selectedIds(people)).toHaveLength(CLIENT_LINK_MAX_ENTRIES);
  });

  it('moves a checked person among the checked, without mutating the list', () => {
    const list = [person('a'), person('b'), person('c')];
    const up = moveChecked(list, 1, -1);
    expect(up.people.map((p) => p.applicationId)).toEqual(['b', 'a', 'c']);
    expect(up.position).toBe(1);
    const down = moveChecked(list, 1, 1);
    expect(down.people.map((p) => p.applicationId)).toEqual(['a', 'c', 'b']);
    expect(down.position).toBe(3);
    expect(list.map((p) => p.applicationId)).toEqual(['a', 'b', 'c']);
  });

  it('jumps over unchecked rows, which stay where they are', () => {
    const list = [person('a'), person('x', false), person('b'), person('y', false)];
    const up = moveChecked(list, 2, -1);
    expect(up.people.map((p) => p.applicationId)).toEqual(['b', 'x', 'a', 'y']);
    expect(up.position).toBe(1);
    // b is the last checked: nothing below it to swap with.
    expect(canMoveChecked(list, 2, 1)).toBe(false);
    expect(moveChecked(list, 2, 1)).toEqual({ people: list, position: null });
  });

  it('never moves an unchecked person or past the ends', () => {
    const list = [person('a'), person('x', false), person('b')];
    expect(canMoveChecked(list, 1, -1)).toBe(false);
    expect(canMoveChecked(list, 1, 1)).toBe(false);
    expect(moveChecked(list, 1, 1).position).toBeNull();
    expect(canMoveChecked(list, 0, -1)).toBe(false);
    expect(canMoveChecked(list, 0, 1)).toBe(true);
    expect(canMoveChecked(list, 2, 1)).toBe(false);
  });

  it('toggles, refusing to check past the cap', () => {
    const list = [person('a'), person('b', false)];
    expect(togglePerson(list, 'b').people.map((p) => p.checked)).toEqual([true, true]);
    expect(togglePerson(list, 'a').people.map((p) => p.checked)).toEqual([false, false]);
    const full = togglePerson(list, 'b', 1);
    expect(full.refused).toBe(true);
    expect(full.people.map((p) => p.checked)).toEqual([true, false]);
    // Unchecking is always allowed.
    expect(togglePerson(list, 'a', 1).refused).toBe(false);
  });

  it('numbers only the checked people and sends them in order', () => {
    const list = [person('a'), person('b', false), person('c')];
    expect([0, 1, 2].map((i) => positionOf(list, i))).toEqual([1, null, 2]);
    expect(selectedIds(list)).toEqual(['a', 'c']);
  });

  it('allows Create with a role, a name and at least one person, when idle', () => {
    const base = { name: 'Cut', roleId: 'r1', people: [person('a')], busy: false };
    expect(canCreateLink(base)).toBe(true);
    expect(canCreateLink({ ...base, name: '  ' })).toBe(false);
    expect(canCreateLink({ ...base, roleId: null })).toBe(false);
    expect(canCreateLink({ ...base, people: [person('a', false)] })).toBe(false);
    expect(canCreateLink({ ...base, busy: true })).toBe(false);
  });
});

describe('rolesForLinks', () => {
  const role = (id: string) => ({ id, title: id }) as unknown as RoleView;
  const stat = (roleId: string, shortlisted: number) => ({
    roleId,
    title: roleId,
    submitted: 0,
    shortlisted,
    booked: 0,
    rejected: 0,
    newCount: 0,
    withTape: 0,
  });

  it('offers only roles with someone shortlisted', () => {
    expect(
      rolesForLinks([role('a'), role('b')], { roles: [stat('a', 0), stat('b', 2)] }).map((r) => r.id),
    ).toEqual(['b']);
  });

  it('offers every role when the counts are unknown', () => {
    expect(rolesForLinks([role('a'), role('b')], null).map((r) => r.id)).toEqual(['a', 'b']);
  });
});
