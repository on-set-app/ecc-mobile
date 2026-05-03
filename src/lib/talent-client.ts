import type {
  CreateTalentProfileInput,
  TalentPublicView,
  UpdateTalentProfileInput,
} from '../shared/dto/talent';
import { apiRequest } from './api';

export function createTalentProfile(input: CreateTalentProfileInput): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'POST', body: input });
}

export function getOwnTalentProfile(): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'GET' });
}

export function updateTalentProfile(input: UpdateTalentProfileInput): Promise<TalentPublicView> {
  return apiRequest<TalentPublicView>('/talents/me', { method: 'PATCH', body: input });
}
