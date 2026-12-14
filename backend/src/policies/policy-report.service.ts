import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PolicyReadingSession } from './policy-reading-session.entity';
import { formatDateGB, lookupGeneratedBy, renderReportPdf } from '../reports/report-pdf.util';

function formatDuration(totalSeconds: number) {
  const s = Math.max(0, totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')} hours ${String(m).padStart(2, '0')} minutes ${String(sec).padStart(2, '0')} seconds`;
}

@Injectable()
export class PolicyReportService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async createSessionReportPdf(session: PolicyReadingSession, requestedBy?: string): Promise<Buffer> {
    const staff = (session as any).staff;
    const staffName = staff ? `${staff.firstName || ''} ${staff.lastName || ''}`.trim() : '';
    const staffNumber = staff?.ilccsNumber || '-';
    const policyTitle = (session as any).policy?.title || session.policyId;
    const status = String((session as any).status || (session.endTime ? 'COMPLETED' : 'IN_PROGRESS'));
    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);

    return renderReportPdf({
      title: 'Policy Compliance Report',
      description: 'Policy reading session for a single staff member.',
      generatedBy,
      summary: [
        {
          label: 'Total duration',
          value: session.totalDurationSeconds != null ? formatDuration(session.totalDurationSeconds) : '-',
          tone: 'grey',
        },
        {
          label: 'Completion status',
          value: status.replace(/_/g, ' '),
          tone: status === 'COMPLETED' ? 'green' : 'amber',
        },
      ],
      detailsTitle: 'Staff and policy',
      details: [
        { label: 'Staff Name', value: staffName || '-' },
        { label: 'Staff Number', value: staffNumber },
        { label: 'Policy Title', value: String(policyTitle ?? '-') },
        { label: 'Version', value: String((session as any).policyVersion ?? '-') },
        { label: 'Date', value: formatDateGB(session.date) },
        { label: 'Day', value: session.day ? String(session.day) : '-' },
      ],
      tableTitle: 'Session result',
      columns: [
        { key: 'start', label: 'Start Time', width: '24%', type: 'datetime' },
        { key: 'end', label: 'End Time', width: '24%', type: 'datetime' },
        { key: 'duration', label: 'Duration', width: '30%' },
        { key: 'status', label: 'Status', width: '22%', type: 'status' },
      ],
      rows: [
        {
          start: session.startTime ?? null,
          end: session.endTime ?? null,
          duration: session.totalDurationSeconds != null ? formatDuration(session.totalDurationSeconds) : '-',
          status,
        },
      ],
      orientation: 'portrait',
    });
  }

  async createMultiSessionReportPdf(sessions: PolicyReadingSession[], requestedBy?: string): Promise<Buffer> {
    if (sessions.length === 0) {
      throw new Error('No sessions provided');
    }

    // Sort sessions by start time
    const sortedSessions = [...sessions].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime(),
    );

    const firstSession = sortedSessions[0];
    const staff = (firstSession as any).staff;
    const staffName = staff ? `${staff.firstName || ''} ${staff.lastName || ''}`.trim() : '';
    const staffNumber = staff?.ilccsNumber || '-';
    const policyTitle = (firstSession as any).policy?.title || firstSession.policyId;

    // Total duration across all sessions
    const totalDurationSeconds = sortedSessions.reduce((sum, s) => sum + (s.totalDurationSeconds || 0), 0);
    const completionStatus = sortedSessions.every((s) => s.status === 'COMPLETED' || s.endTime)
      ? 'COMPLETED'
      : 'IN_PROGRESS';
    const generatedBy = await lookupGeneratedBy(this.dataSource, requestedBy);

    return renderReportPdf({
      title: 'Policy Compliance Report',
      description: 'Policy reading sessions for a staff member on a given date.',
      generatedBy,
      recordCount: sortedSessions.length,
      summary: [
        { label: 'Total sessions', value: sortedSessions.length, tone: 'grey' },
        { label: 'Total duration', value: formatDuration(totalDurationSeconds), tone: 'grey' },
        {
          label: 'Completion status',
          value: completionStatus.replace(/_/g, ' '),
          tone: completionStatus === 'COMPLETED' ? 'green' : 'amber',
        },
      ],
      detailsTitle: 'Staff and policy',
      details: [
        { label: 'Staff Name', value: staffName || '-' },
        { label: 'Staff Number', value: staffNumber },
        { label: 'Policy Title', value: String(policyTitle ?? '-') },
        { label: 'Version', value: String((firstSession as any).policyVersion ?? '-') },
        { label: 'Date', value: formatDateGB(firstSession.date) },
        { label: 'Day', value: firstSession.day ? String(firstSession.day) : '-' },
      ],
      tableTitle: 'Session details',
      columns: [
        { key: 'no', label: 'Session', width: '10%', align: 'center', type: 'number' },
        { key: 'start', label: 'Start Time', width: '22%', type: 'datetime' },
        { key: 'end', label: 'End Time', width: '22%', type: 'datetime' },
        { key: 'duration', label: 'Duration', width: '28%' },
        { key: 'status', label: 'Status', width: '18%', type: 'status' },
      ],
      rows: sortedSessions.map((session, index) => ({
        no: String(index + 1),
        start: session.startTime ?? null,
        end: session.endTime ?? null,
        duration: session.totalDurationSeconds != null ? formatDuration(session.totalDurationSeconds) : '-',
        status: String((session as any).status || (session.endTime ? 'COMPLETED' : 'IN_PROGRESS')),
      })),
      orientation: 'portrait',
    });
  }
}
