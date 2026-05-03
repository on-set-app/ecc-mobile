import type {
  CreateProducerProfileInput,
  ProducerPublicView,
  UpdateProducerProfileInput,
} from '../shared/dto/producer';
import { apiRequest } from './api';

export function createProducerProfile(
  input: CreateProducerProfileInput,
): Promise<ProducerPublicView> {
  return apiRequest<ProducerPublicView>('/producers/me', { method: 'POST', body: input });
}

export function getOwnProducerProfile(): Promise<ProducerPublicView> {
  return apiRequest<ProducerPublicView>('/producers/me', { method: 'GET' });
}

export function updateProducerProfile(
  input: UpdateProducerProfileInput,
): Promise<ProducerPublicView> {
  return apiRequest<ProducerPublicView>('/producers/me', { method: 'PATCH', body: input });
}
