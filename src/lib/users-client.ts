import { apiRequest } from './api';

// =============================================================================
// Users client SDK (Sprint 6 polish).
// -----------------------------------------------------------------------------
// Sync the user's preferred locale to the backend so server-rendered
// notifications + system messages match the language the user is
// actually reading the app in.
// =============================================================================

export function setUserLocale(
  locale: 'en' | 'ar',
): Promise<{ locale: 'en' | 'ar' }> {
  return apiRequest<{ locale: 'en' | 'ar' }>('/me/locale', {
    method: 'PATCH',
    body: { locale },
  });
}
