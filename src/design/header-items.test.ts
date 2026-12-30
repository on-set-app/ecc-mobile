import { iosBarItems, presentItems, type HeaderItem } from './header-items';

const noop = () => {};

describe('presentItems', () => {
  test('drops the items a screen shows only sometimes', () => {
    const save: HeaderItem = { type: 'button', label: 'Save', sf: 'bookmark', onPress: noop };
    expect(presentItems([false, save, null, undefined])).toEqual([save]);
    expect(presentItems(undefined)).toEqual([]);
  });
});

describe('iosBarItems', () => {
  test('a symbol button keeps its label for VoiceOver and the overflow menu', () => {
    const [item] = iosBarItems([
      { type: 'button', label: 'Settings', sf: 'gearshape', onPress: noop, accessibilityHint: 'Opens settings' },
    ]);
    expect(item).toMatchObject({
      type: 'button',
      label: 'Settings',
      accessibilityLabel: 'Settings',
      accessibilityHint: 'Opens settings',
      icon: { type: 'sfSymbol', name: 'gearshape' },
    });
  });

  test('a text item has no icon; Done is the done variant', () => {
    const [select, done] = iosBarItems([
      { type: 'button', label: 'Select', onPress: noop },
      { type: 'button', label: 'Done', onPress: noop, emphasized: true },
    ]);
    expect(select).not.toHaveProperty('variant');
    expect(select).toMatchObject({ icon: undefined });
    expect(done).toMatchObject({ variant: 'done' });
  });

  test('a count shows as a badge in the given colours, none at zero', () => {
    const colors = { backgroundColor: '#000', color: '#fff' };
    const [filters, none] = iosBarItems(
      [
        { type: 'button', label: 'Filters, 2 on', sf: 'line.3.horizontal.decrease.circle', onPress: noop, badge: 2 },
        { type: 'button', label: 'Filters', sf: 'line.3.horizontal.decrease.circle', onPress: noop, badge: 0 },
      ],
      colors,
    );
    expect(filters).toMatchObject({ badge: { value: '2', style: colors } });
    expect(none).not.toHaveProperty('badge');
  });

  test('a menu carries its actions, destructive and selected rows included', () => {
    const remove = jest.fn();
    const [menu] = iosBarItems([
      {
        type: 'menu',
        label: 'More',
        sf: 'ellipsis',
        title: 'Project',
        actions: [
          { label: 'Edit', variant: 'secondary', onPress: noop, selected: true },
          { label: 'Delete', variant: 'destructive', onPress: remove },
        ],
      },
    ]);
    expect(menu.type).toBe('menu');
    if (menu.type !== 'menu') return;
    expect(menu.menu.title).toBe('Project');
    expect(menu.menu.items).toEqual([
      expect.objectContaining({ type: 'action', label: 'Edit', state: 'on' }),
      expect.objectContaining({ type: 'action', label: 'Delete', destructive: true }),
    ]);
    const deleteRow = menu.menu.items[1];
    if (deleteRow.type === 'action') deleteRow.onPress();
    expect(remove).toHaveBeenCalled();
  });

  test('a custom item passes its element through', () => {
    const element = { type: 'View', props: {}, key: null } as never;
    expect(iosBarItems([{ type: 'custom', key: 'spinner', element }])).toEqual([{ type: 'custom', element }]);
  });
});
