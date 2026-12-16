import { projectIdentityErrors } from './project-identity-form';

const t = ((key: string) => key) as never;

describe('projectIdentityErrors', () => {
  it('has nothing to say about a complete step', () => {
    expect(
      projectIdentityErrors(
        { title: 'Ramadan ad', type: 'COMMERCIAL', description: 'A thirty second spot for TV.' },
        t,
      ),
    ).toEqual({});
  });

  it('puts one message under each field that would be refused', () => {
    const errors = projectIdentityErrors({ title: '', type: null, description: '' }, t);
    expect(Object.keys(errors).sort()).toEqual(['description', 'title', 'type']);
    expect(errors.type).toBe('projects.new.errors.type');
  });
});
