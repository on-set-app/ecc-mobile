import {
  BADGES_MIN_INTERVAL_MS,
  BADGES_UNSUPPORTED_RETRY_MS,
  NO_BADGES,
  badgeText,
  createBadgesStore,
  isMissingRoute,
  labelWithCount,
  readBadges,
  spokenCount,
  tabBadgeCount,
  tabBadgeValue,
  type Badges,
} from './badges';
import { tabsForRole } from './tab-bar-layout';

const LRI = '\u2066';
const PDI = '\u2069';

const talentCounts: Badges = { messages: 2, roles: 3, today: 1, projects: null };
const producerCounts: Badges = { messages: 4, roles: null, today: null, projects: 7 };

describe('badgeText', () => {
  it('shows nothing for 0, null and junk', () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(null)).toBeNull();
    expect(badgeText(undefined)).toBeNull();
    expect(badgeText(-3)).toBeNull();
    expect(badgeText(Number.NaN)).toBeNull();
  });

  it('shows the number up to 99, then 99+', () => {
    expect(badgeText(1)).toBe('1');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
    expect(badgeText(12345)).toBe('99+');
  });

  it('never uses Arabic-Indic digits', () => {
    expect(badgeText(42)).toMatch(/^[0-9+]+$/);
  });
});

describe('tabBadgeValue', () => {
  it('is the plain text on iOS', () => {
    expect(tabBadgeValue(5, 'ios')).toBe('5');
    expect(tabBadgeValue(150, 'ios')).toBe('99+');
  });

  it('isolates the text on Android, so the bar keeps Latin digits and "99+"', () => {
    expect(tabBadgeValue(5, 'android')).toBe(`${LRI}5${PDI}`);
    expect(tabBadgeValue(150, 'android')).toBe(`${LRI}99+${PDI}`);
  });

  it('is null with nothing to show', () => {
    expect(tabBadgeValue(0, 'ios')).toBeNull();
    expect(tabBadgeValue(null, 'android')).toBeNull();
  });
});

describe('tabBadgeCount', () => {
  it('gives the talent Today = offers, Roles = invitations, Messages = chats, Profile nothing', () => {
    const shown = tabsForRole('talent').map(({ route }) => [route, tabBadgeCount(route, 'talent', talentCounts)]);
    expect(shown).toEqual([
      ['hub', 1],
      ['explore', 3],
      ['messages', 2],
      ['me', null],
    ]);
  });

  it('gives the producer Projects = new applicants, Messages = chats, Talent and Account nothing', () => {
    const shown = tabsForRole('producer').map(({ route }) => [
      route,
      tabBadgeCount(route, 'producer', producerCounts),
    ]);
    expect(shown).toEqual([
      ['projects', 7],
      ['discover', null],
      ['messages', 4],
      ['me', null],
    ]);
  });

  it("never shows the other role's count", () => {
    const mixed: Badges = { messages: 0, roles: 5, today: 5, projects: 5 };
    expect(tabBadgeCount('projects', 'talent', mixed)).toBeNull();
    expect(tabBadgeCount('hub', 'producer', mixed)).toBeNull();
    expect(tabBadgeCount('explore', 'producer', mixed)).toBeNull();
  });
});

describe('labelWithCount', () => {
  it('puts the count after the label, isolated left-to-right', () => {
    expect(labelWithCount('Invited', 3)).toBe(`Invited ${LRI}3${PDI}`);
    expect(labelWithCount('غير مقروء', 120)).toBe(`غير مقروء ${LRI}99+${PDI}`);
  });

  it('is the label alone with nothing to count', () => {
    expect(labelWithCount('Invited', 0)).toBe('Invited');
    expect(labelWithCount('Invited', null)).toBe('Invited');
  });
});

describe('spokenCount', () => {
  it('is the exact number above zero, else null', () => {
    expect(spokenCount(150)).toBe(150);
    expect(spokenCount(0)).toBeNull();
    expect(spokenCount(null)).toBeNull();
  });
});

describe('readBadges', () => {
  it('reads the four counts', () => {
    expect(readBadges({ messages: 2, roles: 3, today: 0, projects: null })).toEqual({
      messages: 2,
      roles: 3,
      today: 0,
      projects: null,
    });
  });

  it('reads junk as no counts', () => {
    expect(readBadges(null)).toEqual(NO_BADGES);
    expect(readBadges('x')).toEqual(NO_BADGES);
    expect(readBadges({ messages: 'many', roles: -2.5 })).toEqual({ messages: 0, roles: 0, today: null, projects: null });
  });
});

describe('isMissingRoute', () => {
  it('is true only for a 404', () => {
    expect(isMissingRoute({ status: 404 })).toBe(true);
    expect(isMissingRoute({ status: 500 })).toBe(false);
    expect(isMissingRoute(new Error('offline'))).toBe(false);
  });
});

function setup(answers: (() => Promise<unknown>)[], seenAnswers: (() => Promise<unknown>)[] = []) {
  let clock = 1_000;
  const fetchBadges = jest.fn(() => {
    const next = answers.shift();
    if (!next) throw new Error('no answer queued');
    return next();
  });
  const postSeen = jest.fn(() => {
    const next = seenAnswers.shift();
    if (!next) throw new Error('no answer queued');
    return next();
  });
  const store = createBadgesStore({ fetchBadges, postSeen, now: () => clock });
  const changes = jest.fn();
  store.subscribe(changes);
  return { store, fetchBadges, postSeen, changes, tick: (ms: number) => (clock += ms) };
}

const answer = (body: unknown) => () => Promise.resolve(body);
const missing = () => Promise.reject(Object.assign(new Error('Not found'), { status: 404 }));
const offline = () => Promise.reject(new Error('offline'));

describe('badges store', () => {
  it('shows nothing before the first answer', () => {
    const { store, fetchBadges } = setup([]);
    expect(store.getSnapshot()).toEqual(NO_BADGES);
    expect(fetchBadges).not.toHaveBeenCalled();
  });

  it('reads the counts', async () => {
    const { store, changes } = setup([answer(talentCounts)]);
    await store.refresh();
    expect(store.getSnapshot()).toEqual(talentCounts);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it('shares one answer for a few seconds unless forced', async () => {
    const { store, fetchBadges, tick } = setup([answer(talentCounts), answer(talentCounts), answer(talentCounts)]);
    await store.refresh();
    await store.refresh();
    expect(fetchBadges).toHaveBeenCalledTimes(1);
    await store.refresh({ force: true });
    expect(fetchBadges).toHaveBeenCalledTimes(2);
    tick(BADGES_MIN_INTERVAL_MS);
    await store.refresh();
    expect(fetchBadges).toHaveBeenCalledTimes(3);
  });

  it('shows no badges and no error on an older server (404), and leaves the route alone for a while', async () => {
    const { store, fetchBadges, tick } = setup([answer(talentCounts), missing, answer(talentCounts)]);
    await store.refresh();
    await store.refresh({ force: true });
    expect(store.getSnapshot()).toEqual(NO_BADGES);
    await store.refresh({ force: true });
    expect(fetchBadges).toHaveBeenCalledTimes(2);
    tick(BADGES_UNSUPPORTED_RETRY_MS);
    await store.refresh();
    expect(fetchBadges).toHaveBeenCalledTimes(3);
    expect(store.getSnapshot()).toEqual(talentCounts);
  });

  it('keeps the counts on screen when offline', async () => {
    const { store } = setup([answer(talentCounts), offline]);
    await store.refresh();
    await store.refresh({ force: true });
    expect(store.getSnapshot()).toEqual(talentCounts);
  });

  it('takes the fresh counts from mark-seen', async () => {
    const { store, postSeen } = setup([answer(talentCounts)], [answer({ ...talentCounts, roles: 0 })]);
    await store.refresh();
    await store.markSeen({ tab: 'roles' });
    expect(postSeen).toHaveBeenCalledWith({ tab: 'roles' });
    expect(store.getSnapshot().roles).toBe(0);
  });

  it('lets only the newest request paint', async () => {
    let releaseSlow: (value: unknown) => void = () => undefined;
    const slow = () => new Promise((resolve) => (releaseSlow = resolve));
    const { store } = setup([slow, answer({ ...talentCounts, messages: 9 })]);
    const first = store.refresh();
    await store.refresh({ force: true });
    releaseSlow(talentCounts);
    await first;
    expect(store.getSnapshot().messages).toBe(9);
  });

  it('clears on sign-out and drops what was on its way', async () => {
    let release: (value: unknown) => void = () => undefined;
    const pending = () => new Promise((resolve) => (release = resolve));
    const { store } = setup([answer(talentCounts), pending]);
    await store.refresh();
    const late = store.refresh({ force: true });
    store.clear();
    release(producerCounts);
    await late;
    expect(store.getSnapshot()).toEqual(NO_BADGES);
  });
});
