import type { TFunction } from 'i18next';

import {
  EMPTY_PROJECT_EDIT_VALUES,
  projectEditErrors,
  projectEditValuesFromProject,
  projectSaveBody,
  projectSaveNeedsReview,
  scheduleIsRequired,
  showsDeadline,
  type EditedProject,
  type ProjectEditValues,
} from './project-edit-form';
import { CreateProjectInput, UpdateProjectInput, type ProjectView } from '../shared/dto/project';
import type { ProjectStatus } from '../shared/enums';

const t = ((key: string) => key) as unknown as TFunction;
const NOW = new Date('2026-12-22T10:00:00.000Z');

const COMMERCIAL = { key: 'COMMERCIAL', legacyType: 'COMMERCIAL' } as const;
const FILM = { key: 'FILM', legacyType: 'FILM' } as const;

// Far enough ahead that the schema's "not in the past" check never trips.
const SHOOT_START = '2030-01-12T00:00:00.000Z';
const SHOOT_END = '2030-01-14T00:00:00.000Z';
const DEADLINE = '2030-01-05T00:00:00.000Z';

function stored(status: ProjectStatus, extra: Partial<ProjectView> = {}): ProjectView {
  return {
    id: 'p1',
    producerId: 'u1',
    title: 'Summer juice ad',
    type: 'COMMERCIAL',
    description: 'A natural, upbeat on-camera performance.',
    city: 'Giza',
    governorate: 'Giza',
    addressLine: '12 Pyramids Rd',
    coverUrl: null,
    shootStart: SHOOT_START,
    shootEnd: SHOOT_END,
    shootMode: 'RANGE',
    shootDays: [],
    applyDeadline: DEADLINE,
    lat: 30.01,
    lng: 31.2,
    status,
    rolesFrozen: false,
    moderatedAt: null,
    moderatedBy: null,
    closedAt: null,
    rejectionReason: null,
    roles: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...extra,
  };
}

const filled: ProjectEditValues = {
  title: 'Ramadan series',
  type: COMMERCIAL,
  description: 'A family drama for Ramadan, shot in Cairo.',
  schedule: { mode: 'RANGE', shootStart: SHOOT_START, shootEnd: SHOOT_END, shootDays: [] },
  applyDeadline: DEADLINE,
  location: { place: { governorate: 'Cairo', city: 'Maadi' }, pin: { lat: 29.96, lng: 31.25 }, addressLine: 'Road 9' },
};

describe('projectSaveBody — a new project', () => {
  it('sends everything entered, and the body parses as CreateProjectInput', () => {
    const result = projectSaveBody(filled, { support: 'supported', project: null, initialType: null });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body.kind).toBe('create');
    expect(result.body.data).toEqual({
      title: 'Ramadan series',
      typeKey: 'COMMERCIAL',
      description: 'A family drama for Ramadan, shot in Cairo.',
      shootMode: 'RANGE',
      shootStart: SHOOT_START,
      shootEnd: SHOOT_END,
      applyDeadline: DEADLINE,
      governorate: 'Cairo',
      city: 'Maadi',
      lat: 29.96,
      lng: 31.25,
      addressLine: 'Road 9',
    });
    expect(CreateProjectInput.safeParse(result.body.data).success).toBe(true);
  });

  it('leaves out what was not entered: a draft needs only its name, type and brief', () => {
    const values = { ...EMPTY_PROJECT_EDIT_VALUES, title: 'Ramadan series', type: COMMERCIAL, description: filled.description };
    const result = projectSaveBody(values, { support: 'supported', project: null, initialType: null });
    expect(result.ok && result.body.data).toEqual({
      title: 'Ramadan series',
      typeKey: 'COMMERCIAL',
      description: filled.description,
    });
  });

  it('sends separate shoot days with their mode (the schema derives the window)', () => {
    const values = { ...filled, schedule: { mode: 'DAYS' as const, shootStart: null, shootEnd: null, shootDays: ['2030-01-14', '2030-01-12'] } };
    const result = projectSaveBody(values, { support: 'supported', project: null, initialType: null });
    expect(result.ok && result.body.data).toMatchObject({
      shootMode: 'DAYS',
      shootDays: ['2030-01-12', '2030-01-14'],
      shootStart: '2030-01-12T00:00:00.000Z',
      shootEnd: '2030-01-14T00:00:00.000Z',
    });
  });

  it('says the old enum value to a server without the type list', () => {
    const result = projectSaveBody(filled, { support: 'unsupported', project: null, initialType: null });
    expect(result.ok && result.body.data).toMatchObject({ type: 'COMMERCIAL' });
    expect(result.ok && 'typeKey' in result.body.data).toBe(false);
  });

  it('refuses a type that cannot be said to this server, and a body the schema refuses', () => {
    const newKey = { ...filled, type: { key: 'MICRO_DRAMA', legacyType: null } };
    expect(projectSaveBody(newKey, { support: 'unsupported', project: null, initialType: null })).toEqual({
      ok: false,
      reason: 'type',
    });
    const short = projectSaveBody({ ...filled, title: 'A' }, { support: 'supported', project: null, initialType: null });
    expect(short.ok).toBe(false);
    expect(!short.ok && short.reason).toBe('schema');
  });
});

describe('projectSaveBody — an edit', () => {
  const live = stored('PUBLISHED');
  const loaded = (project: ProjectView) => projectEditValuesFromProject(project, COMMERCIAL);

  it('an untouched form sends the name and brief, the pin pair, and nothing that did not move', () => {
    const result = projectSaveBody(loaded(live), { support: 'supported', project: live, initialType: COMMERCIAL });
    expect(result.ok && result.body).toEqual({
      kind: 'update',
      data: { title: live.title, description: live.description, lat: 30.01, lng: 31.2 },
    });
  });

  it('sends the type only when it changed', () => {
    const result = projectSaveBody({ ...loaded(live), type: FILM }, { support: 'supported', project: live, initialType: COMMERCIAL });
    expect(result.ok && result.body.data).toMatchObject({ typeKey: 'FILM' });
  });

  it('sends only the moved shoot bound and the moved deadline, and parses as UpdateProjectInput', () => {
    const moved = '2030-01-20T00:00:00.000Z';
    const values = {
      ...loaded(live),
      schedule: { ...loaded(live).schedule, shootEnd: moved },
      applyDeadline: '2030-01-08T00:00:00.000Z',
    };
    const result = projectSaveBody(values, { support: 'supported', project: live, initialType: COMMERCIAL });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body.data).toMatchObject({
      shootMode: 'RANGE',
      shootEnd: moved,
      applyDeadline: '2030-01-08T00:00:00.000Z',
    });
    expect('shootStart' in result.body.data).toBe(false);
    expect(UpdateProjectInput.safeParse(result.body.data).success).toBe(true);
  });

  it('sends a moved place, a removed pin as null and its street line cleared', () => {
    const values = {
      ...loaded(live),
      location: { place: { governorate: 'Cairo' as const, city: 'Maadi' }, pin: null, addressLine: null },
    };
    const result = projectSaveBody(values, { support: 'supported', project: live, initialType: COMMERCIAL });
    expect(result.ok && result.body.data).toMatchObject({
      governorate: 'Cairo',
      city: 'Maadi',
      lat: null,
      lng: null,
      addressLine: null,
    });
  });

  it('never sends a deadline on a legacy live call whose shoot started without one', () => {
    const legacy = stored('PUBLISHED', { applyDeadline: null, shootStart: '2026-12-20T00:00:00.000Z' });
    const values = loaded(legacy);
    expect(showsDeadline(values, legacy)).toBe(false);
    const result = projectSaveBody(values, { support: 'supported', project: legacy, initialType: COMMERCIAL });
    expect(result.ok && 'applyDeadline' in result.body.data).toBe(false);
  });
});

describe('projectEditErrors — the dates as the state asks', () => {
  const live = stored('PUBLISHED');
  const draft = stored('DRAFT', { shootStart: null, shootEnd: null, applyDeadline: null, city: null, governorate: null });

  it('a live call must keep its shoot dates and a deadline', () => {
    expect(scheduleIsRequired(live)).toBe(true);
    const values = {
      ...projectEditValuesFromProject(live, COMMERCIAL),
      schedule: { mode: 'RANGE' as const, shootStart: null, shootEnd: null, shootDays: [] },
      applyDeadline: null,
    };
    const errors = projectEditErrors(values, live, t, undefined, NOW);
    expect(errors.shootDates).toBe('projects.logistics.errors.shootDatesRequired');
    expect(errors.applyDeadline).toBe('projects.logistics.errors.deadlineRequired');
  });

  it('a draft (and a new project) may be saved without dates or a deadline: submit asks for them', () => {
    expect(scheduleIsRequired(draft)).toBe(false);
    expect(scheduleIsRequired(null)).toBe(false);
    const values = projectEditValuesFromProject(draft, COMMERCIAL);
    expect(projectEditErrors(values, draft, t, undefined, NOW)).toEqual({});
    const fresh = { ...EMPTY_PROJECT_EDIT_VALUES, title: 'Ramadan series', type: COMMERCIAL, description: filled.description };
    expect(projectEditErrors(fresh, null, t, undefined, NOW)).toEqual({});
  });

  it('what a draft enters is still day-checked', () => {
    const values = {
      ...projectEditValuesFromProject(draft, COMMERCIAL),
      schedule: { mode: 'RANGE' as const, shootStart: SHOOT_START, shootEnd: SHOOT_END, shootDays: [] },
      applyDeadline: '2030-02-01T00:00:00.000Z',
    };
    expect(projectEditErrors(values, draft, t, undefined, NOW).applyDeadline).toBe(
      'projects.logistics.errors.deadlineAfterShoot',
    );
  });

  it('the name, type and brief are checked in every state', () => {
    const errors = projectEditErrors({ ...filled, title: '', type: null }, live, t, undefined, NOW);
    expect(errors.title).toBeTruthy();
    expect(errors.type).toBe('projects.new.errors.type');
  });
});

describe('projectSaveNeedsReview', () => {
  const live: EditedProject = stored('PUBLISHED');
  const values = projectEditValuesFromProject(stored('PUBLISHED'), COMMERCIAL);
  const bodyOf = (v: ProjectEditValues, project: EditedProject | null) => {
    const result = projectSaveBody(v, { support: 'supported', project, initialType: COMMERCIAL });
    if (!result.ok) throw new Error('unexpected');
    return result.body;
  };

  it('asks before a live call’s name, type, brief or place changes', () => {
    expect(projectSaveNeedsReview(live, { ...values, title: 'New name' }, bodyOf({ ...values, title: 'New name' }, live), 'COMMERCIAL')).toBe(true);
    expect(projectSaveNeedsReview(live, { ...values, type: FILM }, bodyOf({ ...values, type: FILM }, live), 'COMMERCIAL')).toBe(true);
    const moved = { ...values, location: { ...values.location, place: { governorate: 'Cairo' as const, city: 'Maadi' } } };
    expect(projectSaveNeedsReview(live, moved, bodyOf(moved, live), 'COMMERCIAL')).toBe(true);
  });

  it('does not ask for dates, the deadline or the pin, nor on a draft', () => {
    const dates = { ...values, applyDeadline: '2030-01-08T00:00:00.000Z' };
    expect(projectSaveNeedsReview(live, dates, bodyOf(dates, live), 'COMMERCIAL')).toBe(false);
    const draft = stored('DRAFT');
    const renamed = { ...values, title: 'New name' };
    expect(projectSaveNeedsReview(draft, renamed, bodyOf(renamed, draft), 'COMMERCIAL')).toBe(false);
  });
});
