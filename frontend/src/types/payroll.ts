export type PayType = 'SALARY' | 'HOURLY';

export interface PayrollInfoDto {
  id: string;
  staffId: string;
  salaryOrRate: string | null;
  payType: PayType | null;
  contractType: string | null;
  pensionStatus: string | null;
  bankDetailsMasked: string | null;
  hasBankDetails: boolean;
  payrollNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export const PAY_TYPE_OPTIONS = [
  { value: 'SALARY', label: 'per year' },
  { value: 'HOURLY', label: 'per hour' },
] as const;

export const CONTRACT_TYPE_OPTIONS = ['Zero-hours', 'Part-time', 'Full-time'] as const;

export const PENSION_STATUS_OPTIONS = ['Enrolled', 'Opted out', 'Postponed'] as const;

export const PAYROLL_DOC_TYPES = [
  { value: 'HMRC', label: 'HMRC' },
  { value: 'P45', label: 'P45' },
  { value: 'P60', label: 'P60' },
] as const;

/** Map legacy free-text values onto the nearest display option (case-insensitive). */
export function mapContractType(raw: string | null | undefined): string {
  if (!raw?.trim()) return '';
  const n = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (n.includes('zero')) return 'Zero-hours';
  if (n.includes('part')) return 'Part-time';
  if (n.includes('full')) return 'Full-time';
  const exact = CONTRACT_TYPE_OPTIONS.find((o) => o.toLowerCase() === n);
  return exact ?? raw.trim();
}

export function mapPensionStatus(raw: string | null | undefined): string {
  if (!raw?.trim()) return '';
  const n = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (n.includes('enrol') || n === 'in' || n.includes('opted in') || n.includes('opt in')) {
    return 'Enrolled';
  }
  if (n.includes('opt') && (n.includes('out') || n.includes('opted'))) return 'Opted out';
  if (n.includes('postpon') || n.includes('defer')) return 'Postponed';
  const exact = PENSION_STATUS_OPTIONS.find((o) => o.toLowerCase() === n);
  return exact ?? raw.trim();
}
