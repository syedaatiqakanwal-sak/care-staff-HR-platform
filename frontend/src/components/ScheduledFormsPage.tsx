import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Badge,
    Box,
    Button,
    Center,
    Group,
    Loader,
    Paper,
    Select,
    SimpleGrid,
    Table,
    Text,
    TextInput,
    Title,
    UnstyledButton,
    Alert,
} from '@mantine/core';
import { Calendar, ClipboardList, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { ScheduleFormModal } from './ScheduleFormModal';
import { SortableTh, compareSortValues, nextSortState } from './SortableTh';

const BRAND_GREEN = '#139639';
const BRAND_BLUE = '#267FBA';

type ScheduledFormRecord = {
    id: string;
    formType: string;
    formSubType: string;
    staffName: string;
    staffProfileId: string | null;
    userId: string | null;
    dateOfReview: string;
    status: 'upcoming' | 'due_today' | 'overdue' | 'completed' | 'NOT_SCHEDULED';
    notes: string | null;
    /** Only on NOT_SCHEDULED rows: no review on record (same rule as the Review Due report). */
    neverReviewed?: boolean;
    lastReviewDate?: string | null;
};

type ScheduledFormsSummary = {
    counts: {
        reviews: number;
        appraisals: number;
        supervisions: number;
        dueToday: number;
        totalUpcoming: number;
    };
    records: ScheduledFormRecord[];
};

type StatusFilter = 'all' | 'upcoming' | 'due_today' | 'overdue' | 'completed' | 'not_scheduled' | 'never_reviewed';
type TypeFilter = 'all' | 'appraisal' | 'supervision' | 'review' | 'due_today';

function formTypeLabel(formType: string): string {
    switch (formType) {
        case 'appraisal':
            return 'Appraisal';
        case 'supervision':
            return 'Supervision';
        case 'review':
            return 'Review';
        default:
            return formType ? formType.charAt(0).toUpperCase() + formType.slice(1) : '';
    }
}

function statusLabel(row: ScheduledFormRecord): string {
    if (row.status === 'NOT_SCHEDULED') {
        return row.neverReviewed ? 'Never reviewed' : 'Not scheduled';
    }
    switch (row.status) {
        case 'completed':
            return 'Completed';
        case 'due_today':
            return 'Due today';
        case 'overdue':
            return 'Overdue';
        case 'upcoming':
        default:
            return 'Upcoming';
    }
}

const ScheduledFormsPage = () => {
    const [summary, setSummary] = useState<ScheduledFormsSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [search, setSearch] = useState('');
    const [sortKey, setSortKey] = useState<string | null>('dateOfReview');
    const [sortReversed, setSortReversed] = useState(false);
    const [scheduleStaffUserId, setScheduleStaffUserId] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            // Pull schedule rows and the same due totals the main dashboard uses,
            // so Reviews/Supervisions/Appraisals due never disagree between pages.
            const [schedRes, hrRes] = await Promise.all([
                api.get('/api/v1/dashboard/scheduled-forms'),
                api.get('/api/v1/dashboard/hr-stats').catch(() => null),
            ]);
            const sched = schedRes.data as ScheduledFormsSummary;
            const hr = hrRes?.data as
                | {
                      reviewsDue?: number;
                      appraisalsDue?: number;
                      supervisionsDue?: number;
                  }
                | undefined;
            if (
                hr &&
                typeof hr.reviewsDue === 'number' &&
                typeof hr.appraisalsDue === 'number' &&
                typeof hr.supervisionsDue === 'number'
            ) {
                setSummary({
                    ...sched,
                    counts: {
                        ...sched.counts,
                        reviews: hr.reviewsDue,
                        appraisals: hr.appraisalsDue,
                        supervisions: hr.supervisionsDue,
                    },
                });
            } else {
                setSummary(sched);
            }
        } catch {
            setError('Failed to load scheduled appraisals, reviews and supervisions.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const records = useMemo(() => {
        let rows = summary?.records ?? [];
        if (typeFilter === 'due_today') {
            rows = rows.filter((row) => row.status === 'due_today');
        } else if (typeFilter !== 'all') {
            rows = rows.filter((row) => row.formType === typeFilter);
        }
        if (statusFilter === 'overdue') {
            // Overdue includes staff who have never had a review.
            rows = rows.filter((row) => row.status === 'overdue' || row.neverReviewed === true);
        } else if (statusFilter === 'not_scheduled') {
            rows = rows.filter((row) => row.status === 'NOT_SCHEDULED');
        } else if (statusFilter === 'never_reviewed') {
            rows = rows.filter((row) => row.neverReviewed === true);
        } else if (statusFilter !== 'all') {
            rows = rows.filter((row) => row.status === statusFilter);
        }
        const q = search.trim().toLowerCase();
        if (q) {
            rows = rows.filter((row) => row.staffName.toLowerCase().includes(q));
        }
        if (!sortKey) return rows;
        return [...rows].sort((a, b) => {
            const left =
                sortKey === 'formType'
                    ? formTypeLabel(a.formType)
                    : sortKey === 'status'
                      ? statusLabel(a)
                      : (a as Record<string, unknown>)[sortKey];
            const right =
                sortKey === 'formType'
                    ? formTypeLabel(b.formType)
                    : sortKey === 'status'
                      ? statusLabel(b)
                      : (b as Record<string, unknown>)[sortKey];
            return compareSortValues(left, right, sortReversed);
        });
    }, [summary, typeFilter, statusFilter, search, sortKey, sortReversed]);

    const chooseTypeFilter = (next: TypeFilter) => {
        setTypeFilter((current) => (current === next ? 'all' : next));
    };

    const handleSort = (columnKey: string) => {
        const next = nextSortState(sortKey, sortReversed, columnKey);
        setSortKey(next.key);
        setSortReversed(next.reversed);
    };

    const cardStyle = (active: boolean, color: string) => ({
        cursor: 'pointer',
        outline: active ? `2px solid ${color}` : 'none',
        outlineOffset: 2,
    });

    return (
        <Box p={{ base: 'md', sm: 'lg', md: 'xl' }} style={{ width: '100%' }}>
            <Group justify="space-between" mb="lg" align="flex-start" wrap="wrap">
                <Box>
                    <Title order={2}>Scheduled appraisals & supervisions</Title>
                    <Text c="dimmed" size="sm">
                        Staff booked for a review, appraisal or supervision, plus active staff with nothing booked. Notifications fire when a booked date arrives
                    </Text>
                </Box>
                <Button
                    leftSection={<RefreshCw size={16} />}
                    variant="light"
                    color="green"
                    loading={loading}
                    onClick={() => void load()}
                >
                    Refresh
                </Button>
            </Group>

            {error && (
                <Alert color="red" mb="md">
                    {error}
                </Alert>
            )}

            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md" mb="lg">
                <Paper withBorder p="md" radius="md" onClick={() => chooseTypeFilter('appraisal')} style={cardStyle(typeFilter === 'appraisal', BRAND_GREEN)}>
                    <Group gap="sm">
                        <Calendar size={22} color={BRAND_GREEN} />
                        <Box>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Appraisals due
                            </Text>
                            <Title order={3}>{loading ? '' : summary?.counts.appraisals ?? 0}</Title>
                        </Box>
                    </Group>
                </Paper>
                <Paper withBorder p="md" radius="md" onClick={() => chooseTypeFilter('supervision')} style={cardStyle(typeFilter === 'supervision', BRAND_BLUE)}>
                    <Group gap="sm">
                        <Users size={22} color={BRAND_BLUE} />
                        <Box>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Supervisions due
                            </Text>
                            <Title order={3}>{loading ? '' : summary?.counts.supervisions ?? 0}</Title>
                        </Box>
                    </Group>
                </Paper>
                <Paper withBorder p="md" radius="md" onClick={() => chooseTypeFilter('review')} style={cardStyle(typeFilter === 'review', '#64748b')}>
                    <Group gap="sm">
                        <ClipboardList size={22} color="#64748b" />
                        <Box>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Reviews due
                            </Text>
                            <Title order={3}>{loading ? '' : summary?.counts.reviews ?? 0}</Title>
                        </Box>
                    </Group>
                </Paper>
                <Paper withBorder p="md" radius="md" onClick={() => chooseTypeFilter('due_today')} style={cardStyle(typeFilter === 'due_today', '#ea580c')}>
                    <Group gap="sm">
                        <Calendar size={22} color="#ea580c" />
                        <Box>
                            <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                                Due today
                            </Text>
                            <Title order={3} c="orange.7">
                                {loading ? '' : summary?.counts.dueToday ?? 0}
                            </Title>
                        </Box>
                    </Group>
                </Paper>
            </SimpleGrid>

            <Paper withBorder p="md" radius="md">
                <Group justify="space-between" mb="md" align="flex-end" wrap="wrap" gap="sm">
                    <Text fw={800}>
                        {typeFilter === 'all'
                            ? 'Schedule details'
                            : typeFilter === 'due_today'
                              ? 'Due today'
                              : typeFilter === 'appraisal'
                                ? 'Appraisals'
                                : typeFilter === 'supervision'
                                  ? 'Supervisions'
                                  : 'Reviews'}
                    </Text>
                    <Group gap="sm" wrap="wrap" style={{ flex: 1, justifyContent: 'flex-end' }}>
                        <TextInput
                            placeholder="Search staff name…"
                            value={search}
                            onChange={(e) => setSearch(e.currentTarget.value)}
                            style={{ minWidth: 200, flex: '1 1 200px', maxWidth: 320 }}
                        />
                        <Select
                            placeholder="Status"
                            data={[
                                { value: 'all', label: 'All statuses' },
                                { value: 'upcoming', label: 'Upcoming' },
                                { value: 'due_today', label: 'Due today' },
                                { value: 'overdue', label: 'Overdue (includes never reviewed)' },
                                { value: 'completed', label: 'Completed' },
                                { value: 'not_scheduled', label: 'Not scheduled' },
                                { value: 'never_reviewed', label: 'Never reviewed' },
                            ]}
                            value={statusFilter}
                            onChange={(value) => setStatusFilter((value as StatusFilter) || 'all')}
                            w={260}
                            allowDeselect={false}
                        />
                    </Group>
                </Group>
                {loading ? (
                    <Center py="xl">
                        <Loader color="green" />
                    </Center>
                ) : !records.length ? (
                    <Text c="dimmed" ta="center" py="xl" size="sm">
                        {summary?.records?.length
                            ? 'Nothing matches these filters. Clear search or status, or click a card again to show every row.'
                            : 'No scheduled items yet. Use Schedule Appraisal / Review / Supervision from the Compliance dashboard Quick Actions.'}
                    </Text>
                ) : (
                    <Table.ScrollContainer minWidth={800}>
                        <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                            <Table.Thead>
                                <Table.Tr>
                                    <SortableTh
                                        label="Staff"
                                        columnKey="staffName"
                                        sorted={sortKey}
                                        reversed={sortReversed}
                                        onSort={handleSort}
                                    />
                                    <SortableTh
                                        label="Type"
                                        columnKey="formType"
                                        sorted={sortKey}
                                        reversed={sortReversed}
                                        onSort={handleSort}
                                    />
                                    <Table.Th>Subtype</Table.Th>
                                    <SortableTh
                                        label="Date"
                                        columnKey="dateOfReview"
                                        sorted={sortKey}
                                        reversed={sortReversed}
                                        onSort={handleSort}
                                    />
                                    <SortableTh
                                        label="Status"
                                        columnKey="status"
                                        sorted={sortKey}
                                        reversed={sortReversed}
                                        onSort={handleSort}
                                    />
                                    <Table.Th>Actions</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {records.map((row) => (
                                    <Table.Tr key={row.id}>
                                        <Table.Td>
                                            {row.userId ? (
                                                <UnstyledButton
                                                    component={Link}
                                                    to={`/dashboard/staff/${row.userId}`}
                                                    style={{ fontWeight: 700, fontSize: 13, color: BRAND_BLUE }}
                                                >
                                                    {row.staffName}
                                                </UnstyledButton>
                                            ) : (
                                                <Text size="sm" fw={700}>
                                                    {row.staffName}
                                                </Text>
                                            )}
                                        </Table.Td>
                                        <Table.Td>
                                            {row.status === 'NOT_SCHEDULED' && !row.formType ? (
                                                <Text size="sm" c="dimmed">
                                                    
                                                </Text>
                                            ) : (
                                                <Badge
                                                    size="sm"
                                                    variant="light"
                                                    color={
                                                        row.formType === 'appraisal'
                                                            ? 'green'
                                                            : row.formType === 'supervision'
                                                              ? 'blue'
                                                              : 'gray'
                                                    }
                                                >
                                                    {formTypeLabel(row.formType)}
                                                </Badge>
                                            )}
                                        </Table.Td>
                                        <Table.Td>
                                            <Text size="sm">{row.formSubType || ''}</Text>
                                        </Table.Td>
                                        <Table.Td>
                                            {row.dateOfReview ? (
                                                <Text size="sm" fw={600}>
                                                    {new Date(row.dateOfReview).toLocaleDateString('en-GB', {
                                                        day: '2-digit',
                                                        month: '2-digit',
                                                        year: 'numeric',
                                                    })}
                                                </Text>
                                            ) : (
                                                <Text size="sm" c="dimmed">
                                                    {row.neverReviewed
                                                        ? 'No review on record'
                                                        : row.lastReviewDate
                                                          ? `Last review ${new Date(row.lastReviewDate).toLocaleDateString('en-GB')}`
                                                          : ''}
                                                </Text>
                                            )}
                                        </Table.Td>
                                        <Table.Td>
                                            <Badge
                                                size="sm"
                                                color={
                                                    row.status === 'NOT_SCHEDULED'
                                                        ? row.neverReviewed
                                                            ? 'red'
                                                            : 'gray'
                                                        : row.status === 'completed'
                                                          ? 'green'
                                                          : row.status === 'due_today'
                                                            ? 'orange'
                                                            : row.status === 'overdue'
                                                              ? 'red'
                                                              : 'teal'
                                                }
                                                variant="light"
                                            >
                                                {statusLabel(row)}
                                            </Badge>
                                        </Table.Td>
                                        <Table.Td>
                                            {row.userId ? (
                                                <Group gap="xs" wrap="nowrap">
                                                    {row.status === 'NOT_SCHEDULED' && (
                                                        <Button
                                                            size="xs"
                                                            variant="filled"
                                                            color="green"
                                                            onClick={() => setScheduleStaffUserId(row.userId)}
                                                        >
                                                            Schedule
                                                        </Button>
                                                    )}
                                                    <Button
                                                        component={Link}
                                                        to={`/dashboard/staff/${row.userId}`}
                                                        size="xs"
                                                        variant="light"
                                                        color="blue"
                                                    >
                                                        Open profile
                                                    </Button>
                                                </Group>
                                            ) : (
                                                <Text size="sm" c="dimmed">
                                                    
                                                </Text>
                                            )}
                                        </Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </Table.ScrollContainer>
                )}
            </Paper>

            <ScheduleFormModal
                opened={scheduleStaffUserId !== null}
                onClose={() => setScheduleStaffUserId(null)}
                title="Schedule review, supervision or appraisal"
                formType="review"
                initialStaffId={scheduleStaffUserId}
                allowTypeChange
                onSaved={() => void load()}
            />
        </Box>
    );
};

export default ScheduledFormsPage;
