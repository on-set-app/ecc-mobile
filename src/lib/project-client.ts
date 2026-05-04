import type {
  CreateProjectInput,
  ListMyProjectsQuery,
  ProjectView,
  UpdateProjectInput,
} from '../shared/dto/project';
import { apiRequest } from './api';

// Producer-side project SDK. Admin endpoints stay off the mobile client —
// moderation will live on a future admin web console / CLI.

export function createProject(input: CreateProjectInput): Promise<ProjectView> {
  return apiRequest<ProjectView>('/projects', { method: 'POST', body: input });
}

export function listOwnProjects(query: ListMyProjectsQuery = {}): Promise<ProjectView[]> {
  const search = new URLSearchParams();
  if (query.status) search.set('status', query.status);
  const qs = search.toString();
  return apiRequest<ProjectView[]>(`/projects/me${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export function getProject(id: string): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}`, { method: 'GET' });
}

export function updateProject(id: string, input: UpdateProjectInput): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
}
