import type { CreateReportInput, ReportView } from '../shared/dto/report';

import { apiRequest } from './api';

/**
 * Submit a safety/abuse report. Backend dedups on
 * (reporter, subject, OPEN) — calling twice with the same args returns
 * the same report id.
 */
export function submitReport(input: CreateReportInput): Promise<ReportView> {
  return apiRequest<ReportView>('/reports', { method: 'POST', body: input });
}
