import { TAB_ICONS, tabIconName, type TabIconRoute } from './tab-icons';

const FILL_SUFFIX = '.fill';
const routes = Object.keys(TAB_ICONS) as TabIconRoute[];

describe('TAB_ICONS', () => {
  it('covers every tab shown in the talent and producer bars', () => {
    const talentBar: TabIconRoute[] = ['hub', 'explore', 'applications', 'messages', 'me'];
    const producerBar: TabIconRoute[] = ['projects', 'discover', 'bookings', 'messages', 'me'];
    for (const route of [...talentBar, ...producerBar]) {
      expect(TAB_ICONS[route]).toBeDefined();
    }
  });

  it('pairs each outline with its own .fill twin, or repeats a symbol that has none', () => {
    for (const route of routes) {
      const { outline, filled } = TAB_ICONS[route];
      expect([outline, `${outline}${FILL_SUFFIX}`]).toContain(filled);
      expect(outline.endsWith(FILL_SUFFIX)).toBe(false);
    }
  });
});

describe('tabIconName', () => {
  it('is filled when selected and outline otherwise', () => {
    expect(tabIconName('hub', true)).toBe('house.fill');
    expect(tabIconName('hub', false)).toBe('house');
    expect(tabIconName('messages', true)).toBe('bubble.left.fill');
    expect(tabIconName('messages', false)).toBe('bubble.left');
  });

  it('keeps one symbol where SF Symbols has no filled twin', () => {
    expect(tabIconName('explore', true)).toBe(tabIconName('explore', false));
    expect(tabIconName('bookings', true)).toBe(tabIconName('bookings', false));
  });
});
