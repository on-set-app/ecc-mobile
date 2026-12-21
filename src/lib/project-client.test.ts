import { ProjectView } from '../shared/dto/project';
import { apiRequest } from './api';
import { archiveProject, closeProject } from './project-client';

// project-client reaches for ./api (expo-constants) at import time; the
// request each call makes is what is under test, so a stub is enough
// (babel-jest hoists this above the imports).
jest.mock('./api', () => ({ apiRequest: jest.fn() }));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

const BASE = {
  id: 'pr_1',
  producerId: 'p1',
  title: 'Summer juice ad',
  type: 'COMMERCIAL',
  description: '',
  city: 'Giza',
  governorate: 'Giza',
  addressLine: null,
  coverUrl: null,
  shootStart: null,
  shootEnd: null,
  shootMode: 'RANGE',
  shootDays: [],
  applyDeadline: null,
  lat: null,
  lng: null,
  status: 'DRAFT',
  rolesFrozen: false,
  moderatedAt: null,
  moderatedBy: null,
  closedAt: null,
  rejectionReason: null,
  roles: [],
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
};

beforeEach(() => mockApiRequest.mockReset());

describe('archiveProject', () => {
  it('posts to the project archive route', async () => {
    mockApiRequest.mockResolvedValueOnce(BASE);
    await archiveProject('pr/1');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/pr%2F1/archive', { method: 'POST' });
  });
});

describe('closeProject', () => {
  it('posts to the project close route (Finish)', async () => {
    mockApiRequest.mockResolvedValueOnce({ ...BASE, status: 'CLOSED' });
    await closeProject('pr_1');
    expect(mockApiRequest).toHaveBeenCalledWith('/projects/pr_1/close', { method: 'POST' });
  });
});

describe('ProjectView archive keys', () => {
  it('reads archivedAt and firstPublishedAt from a new server', () => {
    const parsed = ProjectView.parse({
      ...BASE,
      archivedAt: '2026-12-20T10:00:00.000Z',
      firstPublishedAt: '2026-11-02T10:00:00.000Z',
    });
    expect(parsed.archivedAt).toBe('2026-12-20T10:00:00.000Z');
    expect(parsed.firstPublishedAt).toBe('2026-11-02T10:00:00.000Z');
  });

  it('takes null and an older server without either key', () => {
    expect(ProjectView.safeParse({ ...BASE, archivedAt: null, firstPublishedAt: null }).success).toBe(true);
    const old = ProjectView.parse(BASE);
    expect(old.archivedAt).toBeUndefined();
    expect(old.firstPublishedAt).toBeUndefined();
  });
});
