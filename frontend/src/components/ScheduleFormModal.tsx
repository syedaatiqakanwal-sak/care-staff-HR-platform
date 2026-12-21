import { useEffect, useState } from 'react';
import { Button, Group, Modal, Select, Stack, TextInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import axios from 'axios';
import api from '../utils/api';
import { UkDateInput } from './UkDateInput';

export type ScheduleFormType = 'review' | 'supervision' | 'appraisal';

export type StaffOption = {
    value: string;
    label: string;
    startDate: string | null;
};

type RawStaffProfile = {
    user?: { id?: string };
    firstName?: string;
    lastName?: string;
    ilccsNumber?: string;
    lcaNumber?: string;
    startDate?: string | null;
};

/** Months after the start date. Taken from the subtype name, not from a stored rule. */
const SCHEDULE_INTERVAL_MONTHS: Record<string, number> = {
    '2nd Month': 2,
    '3rd Month': 3,
    '4th Month': 4,
    '6 Month': 6,
    '8 Month': 8,
    '9 Month': 9,
    '10 Month': 10,
    '1st Year Appraisal': 12,
    'Second Year Appraisal': 24,
    '1st Year 6th Month': 6,
    '2nd Year 6th Month': 18,
};

function addMonthsToDate(isoDate: string, months: number): string {
    const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return '';
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const firstOfTarget = new Date(Date.UTC(year, month - 1 + months, 1));
    const lastDay = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
    const result = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth(), Math.min(day, lastDay)));
    return result.toISOString().slice(0, 10);
}

export function defaultSubType(type: ScheduleFormType): string {
    return type === 'review' ? '2nd Month' : type === 'appraisal' ? '1st Year Appraisal' : '1st Year 6th Month';
}

const SUBTYPE_OPTIONS: Record<ScheduleFormType, Array<{ value: string; label: string }>> = {
    review: [
        { value: '2nd Month', label: '2nd Month Review' },
        { value: '3rd Month', label: '3rd Month Review' },
        { value: '4th Month', label: '4th Month Review' },
        { value: '6 Month', label: '6 Month Review' },
        { value: '8 Month', label: '8 Month Review' },
        { value: '9 Month', label: '9 Month Review' },
        { value: '10 Month', label: '10 Month Review' },
        { value: 'General Employment Progress Review', label: 'General Employment Progress Review' },
    ],
    appraisal: [
        { value: '1st Year Appraisal', label: 'Annual Appraisal Performance Form 1' },
        { value: 'Second Year Appraisal', label: 'Annual Appraisal Performance Form 2' },
        { value: 'Appraisal Form 3', label: 'Annual Appraisal Performance Form 3 - Objectives' },
        { value: 'Appraisal Form 3 Self Review', label: 'Annual Appraisal Performance Form 3 - Self Review' },
        { value: 'Appraisal Form 4', label: 'Annual Appraisal Performance Form 4 - Objectives' },
        { value: 'Appraisal Form 4 Self Review', label: 'Annual Appraisal Performance Form 4 - Self Review' },
    ],
    supervision: [
        { value: '1st Year 6th Month', label: '1st Year 6th Month Supervision' },
        { value: '2nd Year 6th Month', label: '2nd Year 6th Month Supervision' },
    ],
};

/** Loads the same staff list the dashboard quick actions use (one large page, names only). */
export async function fetchStaffOptions(): Promise<StaffOption[]> {
    const response = await api.get('/api/v1/staff', { params: { page: 1, limit: 200 } });
    const payload = response.data;
    const rows: RawStaffProfile[] = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
    return rows
        .map((p: RawStaffProfile) => {
            const userId = p.user?.id;
            if (!userId) return null;
            const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || p.firstName || 'Staff';
            const lcacs = p.lcaNumber || p.ilccsNumber || 'N/A';
            const startMatch = p.startDate ? String(p.startDate).match(/^(\d{4}-\d{2}-\d{2})/) : null;
            return { value: userId, label: `${fullName} (${lcacs})`, startDate: startMatch ? startMatch[1] : null };
        })
        .filter(Boolean) as StaffOption[];
}

type ScheduleFormModalProps = {
    opened: boolean;
    onClose: () => void;
    title: string;
    formType: ScheduleFormType;
    /** User id of the staff member to pre-select. */
    initialStaffId?: string | null;
    /** Staff list. When omitted the modal loads it itself. */
    staffOptions?: StaffOption[];
    staffLoading?: boolean;
    /** Lets the user switch between review / supervision / appraisal inside the modal. */
    allowTypeChange?: boolean;
    onSaved?: () => void;
};

export const ScheduleFormModal = ({
    opened,
    onClose,
    title,
    formType,
    initialStaffId = null,
    staffOptions: staffOptionsProp,
    staffLoading: staffLoadingProp,
    allowTypeChange = false,
    onSaved,
}: ScheduleFormModalProps) => {
    const [ownOptions, setOwnOptions] = useState<StaffOption[]>([]);
    const [ownLoading, setOwnLoading] = useState(false);
    const [type, setType] = useState<ScheduleFormType>(formType);
    const [subType, setSubType] = useState(defaultSubType(formType));
    const [staffId, setStaffId] = useState<string | null>(initialStaffId);
    const [date, setDate] = useState('');
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const staffOptions = staffOptionsProp ?? ownOptions;
    const staffLoading = staffLoadingProp ?? ownLoading;

    useEffect(() => {
        if (!opened || staffOptionsProp) return;
        let cancelled = false;
        setOwnLoading(true);
        fetchStaffOptions()
            .then((options) => {
                if (!cancelled) setOwnOptions(options);
            })
            .catch(() => {
                notifications.show({ title: 'Error', message: 'Failed to load staff list', color: 'red' });
            })
            .finally(() => {
                if (!cancelled) setOwnLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [opened, staffOptionsProp]);

    // Reset the form every time the modal opens.
    useEffect(() => {
        if (!opened) return;
        setType(formType);
        setSubType(defaultSubType(formType));
        setStaffId(initialStaffId);
        setDate('');
        setNotes('');
    }, [opened, formType, initialStaffId]);

    const suggestDate = (selectedStaffId: string | null, selectedSubType: string) => {
        const months = SCHEDULE_INTERVAL_MONTHS[selectedSubType];
        const startDate = staffOptions.find((option) => option.value === selectedStaffId)?.startDate;
        if (!months || !startDate) return;
        setDate(addMonthsToDate(startDate, months));
    };

    // Once the staff list arrives, suggest a date for a pre-selected staff member.
    useEffect(() => {
        if (!opened || !staffId || date) return;
        suggestDate(staffId, subType);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened, staffOptions, staffId]);

    const submit = async () => {
        if (!staffId || !date || !subType) {
            notifications.show({ title: 'Missing fields', message: 'Please select staff, type, and date', color: 'red' });
            return;
        }
        const selected = staffOptions.find((s) => s.value === staffId);
        const staffName = selected?.label?.split(' (')[0] || 'Staff member';
        setSubmitting(true);
        try {
            await api.post(`/api/v1/staff/${staffId}/review-forms`, {
                formType: type,
                formSubType: subType,
                staffName,
                dateOfReview: date,
                documentationComments: notes || '',
            });
            notifications.show({ title: 'Saved', message: `${type} scheduled successfully`, color: 'green' });
            onClose();
            onSaved?.();
        } catch (error: unknown) {
            const msg = axios.isAxiosError(error) ? error.response?.data?.message || 'Failed to save form' : 'Failed to save form';
            notifications.show({ title: 'Error', message: String(msg), color: 'red' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={title} centered>
            <Stack>
                <Select
                    label="Staff member"
                    placeholder="Select staff"
                    data={staffOptions}
                    value={staffId}
                    onChange={(value) => {
                        setStaffId(value);
                        suggestDate(value, subType);
                    }}
                    searchable
                    disabled={staffLoading}
                />
                {allowTypeChange && (
                    <Select
                        label="Form"
                        value={type}
                        allowDeselect={false}
                        onChange={(value) => {
                            const next = (value as ScheduleFormType) || 'review';
                            const nextSub = defaultSubType(next);
                            setType(next);
                            setSubType(nextSub);
                            suggestDate(staffId, nextSub);
                        }}
                        data={[
                            { value: 'review', label: 'Review' },
                            { value: 'supervision', label: 'Supervision' },
                            { value: 'appraisal', label: 'Appraisal' },
                        ]}
                    />
                )}
                <UkDateInput label="Date" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
                <Select
                    label="Type"
                    value={subType}
                    onChange={(v) => {
                        const next = v || '';
                        setSubType(next);
                        suggestDate(staffId, next);
                    }}
                    data={SUBTYPE_OPTIONS[type]}
                />
                <Textarea label="Notes / details" value={notes} onChange={(e) => setNotes(e.currentTarget.value)} minRows={3} />
                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button color="brandGreen.6" onClick={submit} loading={submitting} disabled={submitting}>
                        {submitting ? 'Saving...' : 'Save'}
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
};

export default ScheduleFormModal;
