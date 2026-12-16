import { CreateProjectInput, UpdateProjectInput } from '../shared/dto/project';

import { projectIdentityErrors, projectIdentityInput } from './project-identity-form';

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

describe('projectIdentityInput', () => {
  // Round 4: projects are text-first and the cover upload is gone, but a
  // cover saved before must survive every save. The body never names the
  // cover, so the server keeps whatever is stored (no `coverKey: null`).
  const values = { title: ' Ramadan ad ', type: 'COMMERCIAL', description: ' A thirty second spot for TV. ' } as const;

  it('sends only the identity fields', () => {
    expect(Object.keys(projectIdentityInput(values)).sort()).toEqual([
      'description',
      'title',
      'type',
    ]);
  });

  it('never clears the cover, as a create or as an edit', () => {
    for (const schema of [CreateProjectInput, UpdateProjectInput]) {
      const parsed = schema.safeParse(projectIdentityInput(values));
      expect(parsed.success).toBe(true);
      const body = parsed.data as Record<string, unknown>;
      expect(body).not.toHaveProperty('coverKey');
      expect(body).not.toHaveProperty('coverUrl');
    }
  });
});
