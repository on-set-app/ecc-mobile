import { TAB_ICON_STROKE, TAB_ICON_STROKE_SELECTED, TAB_ICONS, tabIconStroke, type TabIconRoute } from './tab-icons';

describe('TAB_ICONS', () => {
  it('covers every tab shown in the talent and producer bars', () => {
    const talentBar: TabIconRoute[] = ['hub', 'explore', 'messages', 'me'];
    const producerBar: TabIconRoute[] = ['projects', 'discover', 'messages', 'me'];
    for (const route of [...talentBar, ...producerBar]) {
      expect(TAB_ICONS[route]).toMatch(/^M/);
    }
  });

  it('draws Projects as a folder, not a film strip, and both searches with one glyph', () => {
    expect(TAB_ICONS.projects).not.toBe(TAB_ICONS.hub);
    expect(TAB_ICONS.explore).toBe(TAB_ICONS.discover);
  });

  it('draws the Messages bubble with its three dots', () => {
    expect(TAB_ICONS.messages.match(/h\.1/g)).toHaveLength(3);
  });
});

describe('tabIconStroke', () => {
  it('keeps the outline and only thickens the stroke when selected', () => {
    expect(tabIconStroke(false)).toBe(TAB_ICON_STROKE);
    expect(tabIconStroke(true)).toBe(TAB_ICON_STROKE_SELECTED);
    expect(TAB_ICON_STROKE_SELECTED).toBeGreaterThan(TAB_ICON_STROKE);
  });
});
