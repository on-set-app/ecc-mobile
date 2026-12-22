import { PLAN_OPTIONS, planCopyKeys, planOf, planParam, readPlanView } from './plan';

describe('plans', () => {
  it('lists FREE then PRO', () => {
    expect(PLAN_OPTIONS).toEqual(['FREE', 'PRO']);
  });

  it('reads an account without a plan as FREE', () => {
    expect(planOf(undefined)).toBe('FREE');
    expect(planOf({})).toBe('FREE');
    expect(planOf({ plan: null })).toBe('FREE');
    expect(planOf({ plan: 'PRO' })).toBe('PRO');
    expect(planOf({ plan: 'ENTERPRISE' })).toBe('FREE');
  });

  it('reads the plan answer, and nothing else', () => {
    expect(readPlanView({ plan: 'PRO', planChangedAt: '2026-12-21T10:00:00.000Z' })).toEqual({
      plan: 'PRO',
      planChangedAt: '2026-12-21T10:00:00.000Z',
    });
    expect(readPlanView({ plan: 'FREE', planChangedAt: null })?.plan).toBe('FREE');
    expect(readPlanView({ plan: 'TRIAL', planChangedAt: null })).toBeNull();
    expect(readPlanView(null)).toBeNull();
  });

  it('takes only a known plan from a route param', () => {
    expect(planParam('PRO')).toBe('PRO');
    expect(planParam(['FREE'])).toBe('FREE');
    expect(planParam('pro')).toBeNull();
    expect(planParam(undefined)).toBeNull();
  });

  it('keys each plan its own name and line', () => {
    expect(planCopyKeys('PRO')).toEqual({ name: 'plan.plans.PRO.name', body: 'plan.plans.PRO.body' });
  });
});
