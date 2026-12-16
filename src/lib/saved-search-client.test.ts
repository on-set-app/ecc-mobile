// The requests the client makes are what is under test; ./api reaches for
// expo-constants at import time (jest hoists the mock above the imports).
import type { CreateSavedSearchInput } from '../shared/dto/saved-search';
import { apiRequest } from './api';
import { listOpenRoles } from './discovery-client';
import { createSavedSearch } from './saved-search-client';

jest.mock('./api', () => ({ apiRequest: jest.fn() }));

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => {
  jest.clearAllMocks();
  mockApiRequest.mockResolvedValue({});
});

it('never sends a project filter when creating a saved search', async () => {
  const input = {
    name: 'Actor',
    filters: { category: 'ACTOR', projectId: 'p1' },
    frequency: 'DAILY',
  } as unknown as CreateSavedSearchInput;
  await createSavedSearch(input);
  expect(mockApiRequest).toHaveBeenCalledWith('/talents/me/saved-searches', {
    method: 'POST',
    body: { name: 'Actor', filters: { category: 'ACTOR' }, frequency: 'DAILY' },
  });
});

it('sends the project filter on the feed read', async () => {
  await listOpenRoles({ projectId: 'p 1', limit: 50 });
  expect(mockApiRequest).toHaveBeenCalledWith('/discover/roles?projectId=p+1&limit=50', {
    method: 'GET',
  });
});
