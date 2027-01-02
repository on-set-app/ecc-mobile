import { menuActionsOf } from './menu-actions';

describe('menuActionsOf (the system menu behind ActionMenu)', () => {
  it('keys each action by its position and keeps its label', () => {
    expect(menuActionsOf([{ label: 'Edit' }, { label: 'Share' }])).toEqual([
      { id: '0', title: 'Edit' },
      { id: '1', title: 'Share' },
    ]);
  });

  it('makes a destructive action red and leaves the others plain', () => {
    const [plain, secondary, destructive] = menuActionsOf([
      { label: 'Report', variant: 'primary' },
      { label: 'Copy', variant: 'secondary' },
      { label: 'Turn off', variant: 'destructive' },
    ]);
    expect(plain.attributes).toBeUndefined();
    expect(secondary.attributes).toBeUndefined();
    expect(destructive.attributes).toEqual({ destructive: true });
  });

  it('ticks the current choice only', () => {
    const [chosen, other] = menuActionsOf([
      { label: 'Public', selected: true },
      { label: 'Hidden', selected: false },
    ]);
    expect(chosen.state).toBe('on');
    expect(other.state).toBeUndefined();
  });

  it('passes the icon on as an SF Symbol and drops the detail line', () => {
    const [action] = menuActionsOf([{ label: 'Project details', icon: 'folder', detail: 'Summer campaign' }]);
    expect(action).toEqual({ id: '0', title: 'Project details', image: 'folder' });
  });
});
