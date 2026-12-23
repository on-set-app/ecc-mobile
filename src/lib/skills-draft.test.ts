import { createSkillsDraftStore } from './skills-draft';

describe('skills draft', () => {
  test('is empty until Edit profile starts it', () => {
    const store = createSkillsDraftStore();
    expect(store.read()).toBeNull();
    store.set([{ skill: 'سباحة' }]);
    expect(store.read()).toBeNull();
  });

  test('holds the picks between the two screens, as copies', () => {
    const store = createSkillsDraftStore();
    const initial = [{ skill: 'سباحة' }];
    store.start(initial);
    expect(store.read()).toEqual(initial);
    expect(store.read()).not.toBe(initial);
    store.set([{ skill: 'سباحة' }, { skill: 'ارتجال', level: 'BEGINNER' }]);
    expect(store.read()).toHaveLength(2);
  });

  test('clearing drops the picks and tells listeners once', () => {
    const store = createSkillsDraftStore();
    const listener = jest.fn();
    const stop = store.subscribe(listener);
    store.start([]);
    store.clear();
    store.clear();
    expect(store.read()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    store.start([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
