import type { CreateReportInput, GeneralReportInput, ReportView } from '../shared/dto/report';

import { apiRequest } from './api';

/**
 * Submit a safety/abuse report. Backend dedups on
 * (reporter, subject, OPEN) — calling twice with the same args returns
 * the same report id.
 */
export function submitReport(input: CreateReportInput): Promise<ReportView> {
  return apiRequest<ReportView>('/reports', { method: 'POST', body: input });
}

/**
 * Report a concern: a GENERAL report (contract B8). A server without B8
 * answers 404 / 405, JSON or not (see nonJsonErrorAsApiError), and the
 * form falls back to email.
 */
export function submitGeneralReport(input: GeneralReportInput): Promise<ReportView> {
  return apiRequest<ReportView>('/reports', { method: 'POST', body: input, nonJsonErrorAsApiError: true });
}
