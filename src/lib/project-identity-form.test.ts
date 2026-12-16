import { CreateProjectInput, UpdateProjectInput } from '../shared/dto/project';

import { projectIdentityErrors, projectIdentityInput } from './project-identity-form';
import { legacyChoice } from './project-types';

const t = ((key: string) => key) as never;

const COMMERCIAL = legacyChoice('COMMERCIAL');
const FEATURE = { key: 'FEATURE_FILM', legacyType: 'FILM' } as const;
const PODCAST = { key: 'PODCAST', legacyType: null };

describe('projectIdentityErrors', () => {
  it('has nothing to say about a complete step', () => {
    expect(
      projectIdentityErrors(
        { title: 'Ramadan ad', type: COMMERCIAL, description: 'A thirty second spot for TV.' },
        t,
      ),
    ).toEqual({});
  });

  it('takes any key from the list, known to this build or not', () => {
    const values = { title: 'Ramadan ad', type: PODCAST, description: 'A thirty second spot for TV.' };
    expect(projectIdentityErrors(values, t)).toEqual({});
  });

  it('treats a key the server refused as no type, so the save is blocked', () => {
    const values = { title: 'Ramadan ad', type: FEATURE, description: 'A thirty second spot for TV.' };
    expect(projectIdentityErrors(values, t, new Set(['FEATURE_FILM']))).toEqual({
      type: 'projects.new.errors.type',
    });
    expect(projectIdentityErrors(values, t, new Set(['PODCAST']))).toEqual({});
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
  const values = { title: ' Ramadan ad ', type: COMMERCIAL, description: ' A thirty second spot for TV. ' };

  it('sends the identity fields, trimmed, with the type as this server understands it', () => {
    expect(projectIdentityInput(values, { support: 'supported' })).toEqual({
      title: 'Ramadan ad',
      typeKey: 'COMMERCIAL',
      description: 'A thirty second spot for TV.',
    });
    expect(projectIdentityInput(values, { support: 'unsupported' })).toEqual({
      title: 'Ramadan ad',
      type: 'COMMERCIAL',
      description: 'A thirty second spot for TV.',
    });
  });

  it('never clears the cover, as a create or as an edit', () => {
    for (const support of ['supported', 'unsupported', 'unknown'] as const) {
      for (const schema of [CreateProjectInput, UpdateProjectInput]) {
        const parsed = schema.safeParse(projectIdentityInput(values, { support }));
        expect(parsed.success).toBe(true);
        const body = parsed.data as Record<string, unknown>;
        expect(body).not.toHaveProperty('coverKey');
        expect(body).not.toHaveProperty('coverUrl');
      }
    }
  });

  it('leaves an unchanged type out of an edit, which the update schema accepts', () => {
    const edit = projectIdentityInput(
      { ...values, type: FEATURE },
      { support: 'supported', initial: FEATURE },
    );
    expect(edit).toEqual({ title: 'Ramadan ad', description: 'A thirty second spot for TV.' });
    expect(UpdateProjectInput.safeParse(edit).success).toBe(true);
    // …but a create must name one.
    expect(CreateProjectInput.safeParse(edit).success).toBe(false);
  });

  it('is null with no type, or one an old server cannot be told', () => {
    expect(projectIdentityInput({ ...values, type: null }, { support: 'supported' })).toBeNull();
    expect(projectIdentityInput({ ...values, type: PODCAST }, { support: 'unsupported' })).toBeNull();
  });
});
