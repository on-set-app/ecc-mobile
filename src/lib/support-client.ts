import type { CreateSupportRequestInput, SupportRequestView } from '../shared/dto/support';
import { apiRequest } from './api';

/** Contact support (contract B8): stored for the team's support inbox. */
export function createSupportRequest(input: CreateSupportRequestInput): Promise<SupportRequestView> {
  return apiRequest<SupportRequestView>('/support', { method: 'POST', body: input });
}
