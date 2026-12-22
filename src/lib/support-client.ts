import type { CreateSupportRequestInput, SupportRequestView } from '../shared/dto/support';
import { apiRequest } from './api';

/**
 * Contact support (contract B8): stored for the team's support inbox. A
 * server without the route answers 404 / 405, JSON or not (see
 * nonJsonErrorAsApiError), and the form falls back to email.
 */
export function createSupportRequest(input: CreateSupportRequestInput): Promise<SupportRequestView> {
  return apiRequest<SupportRequestView>('/support', { method: 'POST', body: input, nonJsonErrorAsApiError: true });
}
