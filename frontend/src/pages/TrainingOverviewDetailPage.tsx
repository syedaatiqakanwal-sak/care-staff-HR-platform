import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Badge,
    Box,
    Button,
    Center,
    Group,
    Loader,
    Modal,
    Paper,
    SimpleGrid,
    Stack,
    Tabs,
    Text,
    ThemeIcon,
    Title,
    Tooltip,
    UnstyledButton,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
    ArrowLeft,
    Award,
    BookOpen,
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    Download,
    Eye,
    FileCheck,
    RefreshCw,
} from 'lucide-react';
import api from '../utils/api';
import { InHouseTrainingTab } from '../components/profile/InHouseTrainingTab';

const HEADER_BG = '#0a1628';
const GREEN = '#16a34a';
const CYAN = '#06b6d4';
const PENDING_ORANGE = '#f97316';

type Course = {
    id?: string;
    title: string;
    month: number;
    provider: string;
    categories?: string[];
};

type TrainingRecord = {
    id: string;
    courseName: string;
    status: string;
    enrollmentDate?: string | null;
    completedAt?: string | null;
    subModule?: string | null;
};

type Certificate = {
    id: string;
    courseName: string;
    subModule?: string | null;
    provider?: string;
    status: string;
    issuedAt?: string | null;
    monthNumber?: number;
};

type OverviewStaff = {
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    ilccsNumber: string;
    employmentStatus: string;
    standard: { total: number; completed: number; pending: number };
    inhouse: { total: number; completed: number; pending: number };
};

/** Card model aligned with StaffCertificatesViewPage CertificateItem display fields. */
type MergedCourseCard = {
    key: string;
    title: string;
    provider: string;
    month: number;
    completed: boolean;
    displayDate: string | null;
    isEstimatedDate: boolean;
    offsetDays: number;
    certificateId: string | null;
};

function norm(value: string | null | undefined): string {
    return String(value || '').trim().toLowerCase();
}

function initials(firstName: string, lastName: string): string {
    const a = (firstName || '').trim().charAt(0);
    const b = (lastName || '').trim().charAt(0);
    return `${a}${b}`.toUpperCase() || '?';
}

function formatDisplayDate(value: string | Date | null | undefined): string | null {
    if (!value) return null;
    const dt = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(dt.getTime())) {
        const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
        if (!match) return null;
        const [y, m, d] = match[1].split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    }
    return dt.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

/** Same 15–20 day offset seed approach used by isolated-certificates estimated dates. */
function hashString(input: string): number {
    let hash = 0;
    for (let i = 0; i < input.length; i += 1) {
        hash = (hash << 5) - hash + input.charCodeAt(i);
        hash |= 0;
    }
    return hash;
}

function canEditInHouse(): boolean {
    const role = String(localStorage.getItem('role') || '').toLowerCase();
    return role === 'admin' || role === 'hr';
}

export function TrainingOverviewDetailPage() {
    const { userId = '' } = useParams<{ userId: string }>();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [staff, setStaff] = useState<OverviewStaff | null>(null);
    const [courses, setCourses] = useState<Course[]>([]);
    const [trainingRecords, setTrainingRecords] = useState<TrainingRecord[]>([]);
    const [certificates, setCertificates] = useState<Certificate[]>([]);
    const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all');
    const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
    const [viewer, setViewer] = useState<{ title: string; url: string } | null>(null);
    const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

    const loadData = useCallback(async (isSync = false) => {
        if (!userId) return;
        if (isSync) setSyncing(true);
        else setLoading(true);
        try {
            const [overviewRes, coursesRes, trainingRes, certsRes] = await Promise.all([
                api.get('/api/v1/dashboard/training-overview'),
                api.get('/api/v1/courses'),
                api.get(`/api/v1/training/staff/${userId}`),
                api.get(`/api/v1/certificates/staff/${userId}`),
            ]);

            const overviewRows: OverviewStaff[] = Array.isArray(overviewRes.data) ? overviewRes.data : [];
            setStaff(overviewRows.find((r) => r.userId === userId) || null);
            setCourses(Array.isArray(coursesRes.data) ? coursesRes.data : []);
            setTrainingRecords(Array.isArray(trainingRes.data) ? trainingRes.data : []);

            const flatCerts = Array.isArray(certsRes.data)
                ? certsRes.data.flatMap((g: { certificates?: Certificate[] }) => g.certificates || [])
                : [];
            setCertificates(flatCerts);
        } catch (err) {
            console.error('Failed to load training overview detail', err);
            notifications.show({
                title: 'Error',
                message: 'Failed to load training details.',
                color: 'red',
            });
        } finally {
            setLoading(false);
            setSyncing(false);
        }
    }, [userId]);

    useEffect(() => {
        void loadData(false);
    }, [loadData]);

    useEffect(() => {
        return () => {
            if (viewer?.url) URL.revokeObjectURL(viewer.url);
        };
    }, [viewer]);

    const profileForInHouse = useMemo(
        () => ({
            id: userId,
            user: { id: userId },
            firstName: staff?.firstName,
            lastName: staff?.lastName,
            ilccsNumber: staff?.ilccsNumber,
        }),
        [userId, staff],
    );

    const monthOptions = useMemo(() => {
        return Array.from(
            new Set(courses.filter((c) => (c.month || 0) >= 1).map((c) => c.month)),
        ).sort((a, b) => a - b);
    }, [courses]);

    const mergedCards = useMemo(() => {
        const byName = new Map<string, TrainingRecord>();
        for (const rec of trainingRecords) {
            byName.set(norm(rec.courseName), rec);
        }

        const certByName = new Map<string, Certificate>();
        for (const cert of certificates) {
            const key = norm(cert.courseName);
            const existing = certByName.get(key);
            if (!existing || cert.status === 'Completed') {
                certByName.set(key, cert);
            }
        }

        const cards: MergedCourseCard[] = courses
            .filter((c) => (c.month || 0) >= 1)
            .map((course) => {
                const key = norm(course.title);
                const record = byName.get(key);
                const cert = certByName.get(key);
                const completed =
                    record?.status === 'COMPLETED' || cert?.status === 'Completed';

                let displayDate: string | null = null;
                let isEstimatedDate = false;
                let offsetDays = 0;

                if (completed) {
                    displayDate = formatDisplayDate(record?.completedAt || cert?.issuedAt || null);
                    isEstimatedDate = false;
                } else if (record?.enrollmentDate) {
                    const seed = hashString(record.id || cert?.id || course.title);
                    offsetDays = 15 + (Math.abs(seed) % 6);
                    const base = new Date(record.enrollmentDate);
                    if (!Number.isNaN(base.getTime())) {
                        const estimated = new Date(base.getTime() + offsetDays * 24 * 60 * 60 * 1000);
                        displayDate = formatDisplayDate(estimated);
                        isEstimatedDate = true;
                    }
                }

                return {
                    key: `${course.id || course.title}-${course.month}`,
                    title: course.title,
                    provider: course.provider || cert?.provider || 'ILC',
                    month: course.month || 0,
                    completed,
                    displayDate,
                    isEstimatedDate,
                    offsetDays,
                    certificateId: cert?.id || null,
                };
            });

        return cards
            .filter((card) => {
                if (statusFilter === 'completed' && !card.completed) return false;
                if (statusFilter === 'pending' && card.completed) return false;
                if (monthFilter !== 'all' && card.month !== monthFilter) return false;
                return true;
            })
            .sort((a, b) => a.month - b.month || a.title.localeCompare(b.title));
    }, [courses, trainingRecords, certificates, statusFilter, monthFilter]);

    const groupedByMonth = useMemo(() => {
        const map = new Map<number, MergedCourseCard[]>();
        for (const card of mergedCards) {
            const list = map.get(card.month) || [];
            list.push(card);
            map.set(card.month, list);
        }
        return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
    }, [mergedCards]);

    const handleViewCertificate = async (card: MergedCourseCard) => {
        if (!card.certificateId) {
            notifications.show({
                title: 'Certificate unavailable',
                message: 'No certificate file is available for this course yet.',
                color: 'orange',
            });
            return;
        }
        // Use card.key (never null) — certificateId is null on incomplete cards and
        // would match initial actionLoadingId (null), keeping buttons stuck loading.
        setActionLoadingId(card.key);
        try {
            for (let attempt = 0; attempt < 2; attempt++) {
                const tokenRes = await api.post(`/api/v1/certificates/${card.certificateId}/view-token`);
                const viewToken = tokenRes.data?.token as string;
                const streamUrl = `/api/v1/certificates/${card.certificateId}/stream?token=${viewToken}`;
                try {
                    const streamRes = await api.get(streamUrl, { responseType: 'blob' });
                    const contentType = (streamRes.headers['content-type'] as string) || 'application/pdf';
                    const url = window.URL.createObjectURL(new Blob([streamRes.data], { type: contentType }));
                    setViewer({ title: card.title, url });
                    return;
                } catch (streamErr: any) {
                    if (streamErr?.response?.status === 401 && attempt === 0) continue;
                    throw streamErr;
                }
            }
        } catch (err: any) {
            console.error(err);
            notifications.show({
                title: 'Viewing Error',
                message: err?.response?.data?.message || 'Could not open certificate.',
                color: 'red',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleDownloadCertificate = async (card: MergedCourseCard) => {
        if (!card.certificateId) {
            notifications.show({
                title: 'Certificate unavailable',
                message: 'No certificate file is available for this course yet.',
                color: 'orange',
            });
            return;
        }
        setActionLoadingId(card.key);
        try {
            const response = await api.get(`/api/v1/certificates/${card.certificateId}/download`, {
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            const safeName = card.title.replace(/[^a-zA-Z0-9_\- ]/g, '_');
            link.setAttribute('download', `${safeName}_Certificate.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            window.URL.revokeObjectURL(url);
            notifications.show({
                title: 'Download Started',
                message: `Certificate for "${card.title}" downloaded successfully.`,
                color: 'teal',
            });
        } catch (err: any) {
            console.error(err);
            notifications.show({
                title: 'Download Failed',
                message: err?.response?.data?.message || 'Could not download certificate.',
                color: 'red',
            });
        } finally {
            setActionLoadingId(null);
        }
    };

    if (loading) {
        return (
            <Center h={320}>
                <Loader color="brandGreen.6" />
            </Center>
        );
    }

    const name = staff
        ? [staff.firstName, staff.lastName].filter(Boolean).join(' ').trim() || 'Staff'
        : 'Staff';

    return (
        <Box>
            <style>{`
                .cpd-course-card {
                    position: relative;
                    border-radius: 20px;
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.94) 0%, rgba(255, 255, 255, 0.72) 100%) !important;
                    backdrop-filter: blur(24px) saturate(180%);
                    -webkit-backdrop-filter: blur(24px) saturate(180%);
                    border: 1.5px solid rgba(255, 255, 255, 0.95) !important;
                    box-shadow: 0 8px 24px -4px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.02);
                    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.28s ease, border-color 0.28s ease, background 0.28s ease;
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                }
                .cpd-course-card:hover {
                    transform: translateY(-6px) scale(1.015);
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(255, 255, 255, 0.84) 100%) !important;
                    box-shadow: 0 20px 38px -8px rgba(30, 186, 242, 0.22), 0 8px 16px -4px rgba(15, 23, 42, 0.06);
                    border-color: rgba(30, 186, 242, 0.5) !important;
                }
            `}</style>
            <Box
                px={{ base: 'md', md: 'xl' }}
                py="lg"
                mb="md"
                style={{ background: HEADER_BG, color: '#fff', borderRadius: 16 }}
            >
                <Group justify="space-between" align="flex-start" mb="md" wrap="wrap">
                    <Button
                        variant="subtle"
                        color="gray"
                        leftSection={<ArrowLeft size={16} />}
                        onClick={() => navigate('/dashboard/training-overview')}
                        styles={{ root: { color: '#cbd5e1' } }}
                    >
                        Back to Training Overview
                    </Button>
                    <Button
                        variant="filled"
                        loading={syncing}
                        leftSection={<RefreshCw size={16} />}
                        onClick={() => void loadData(true)}
                        style={{ background: GREEN }}
                    >
                        Sync Latest 🔄
                    </Button>
                </Group>

                <Group align="flex-start" gap="lg" wrap="wrap" mb="lg">
                    <Box
                        style={{
                            width: 64,
                            height: 64,
                            borderRadius: '50%',
                            background: `linear-gradient(145deg, ${GREEN} 0%, ${CYAN} 100%)`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 900,
                            fontSize: 22,
                        }}
                    >
                        {initials(staff?.firstName || '', staff?.lastName || '')}
                    </Box>
                    <Box style={{ minWidth: 0, flex: 1 }}>
                        <Title order={2} fw={900} style={{ letterSpacing: '-0.3px' }}>
                            {name}
                        </Title>
                        <Badge mt={6} style={{ background: CYAN, color: '#083344' }}>
                            {staff?.ilccsNumber || 'N/A'}
                        </Badge>
                        {staff?.email ? (
                            <Text size="sm" c="gray.4" mt={6}>
                                {staff.email}
                            </Text>
                        ) : null}
                    </Box>
                </Group>

                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    <Box p="md" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }}>
                        <Text size="xs" fw={800} tt="uppercase" c="gray.4" mb={8}>
                            Standard
                        </Text>
                        <Group gap="lg" wrap="wrap">
                            <Text size="sm" fw={700} c="#ffffff">
                                Enrolled {staff?.standard.total ?? 0}
                            </Text>
                            <Text size="sm" fw={700} c={GREEN}>
                                ✅ {staff?.standard.completed ?? 0}
                            </Text>
                            <Text size="sm" fw={700} c={PENDING_ORANGE}>
                                ⏳ {staff?.standard.pending ?? 0}
                            </Text>
                        </Group>
                    </Box>
                    <Box p="md" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 }}>
                        <Text size="xs" fw={800} tt="uppercase" c="gray.4" mb={8}>
                            In-House
                        </Text>
                        <Group gap="lg" wrap="wrap">
                            <Text size="sm" fw={700} c="#ffffff">
                                Enrolled {staff?.inhouse.total ?? 0}
                            </Text>
                            <Text size="sm" fw={700} c={GREEN}>
                                ✅ {staff?.inhouse.completed ?? 0}
                            </Text>
                            <Text size="sm" fw={700} c={PENDING_ORANGE}>
                                ⏳ {staff?.inhouse.pending ?? 0}
                            </Text>
                        </Group>
                    </Box>
                </SimpleGrid>
            </Box>

            <Tabs defaultValue="standard" keepMounted={false}>
                <Tabs.List mb="md">
                    <Tabs.Tab value="standard">📋 Standard Training Plan</Tabs.Tab>
                    <Tabs.Tab value="inhouse">🏠 In-House Training Plan</Tabs.Tab>
                </Tabs.List>

                <Tabs.Panel value="standard">
                    <Group gap="xs" mb="md" wrap="wrap">
                        {[
                            { key: 'all', label: 'All' },
                            { key: 'completed', label: 'Completed' },
                            { key: 'pending', label: 'Pending' },
                        ].map((item) => {
                            const active =
                                item.key === 'all'
                                    ? statusFilter === 'all' && monthFilter === 'all'
                                    : statusFilter === item.key;
                            return (
                                <UnstyledButton
                                    key={item.key}
                                    onClick={() => {
                                        setStatusFilter(item.key as 'all' | 'completed' | 'pending');
                                        setMonthFilter('all');
                                    }}
                                >
                                    <Badge
                                        size="lg"
                                        radius="sm"
                                        variant={active ? 'filled' : 'light'}
                                        color={item.key === 'pending' ? 'orange' : item.key === 'completed' ? 'teal' : 'blue'}
                                        style={
                                            active
                                                ? {
                                                      background:
                                                          item.key === 'pending'
                                                              ? PENDING_ORANGE
                                                              : item.key === 'completed'
                                                                ? GREEN
                                                                : CYAN,
                                                      color: '#fff',
                                                  }
                                                : undefined
                                        }
                                    >
                                        {item.label}
                                    </Badge>
                                </UnstyledButton>
                            );
                        })}
                        {monthOptions.map((m) => (
                            <UnstyledButton
                                key={m}
                                onClick={() => {
                                    setMonthFilter(m);
                                    setStatusFilter('all');
                                }}
                            >
                                <Badge
                                    size="lg"
                                    radius="sm"
                                    variant={monthFilter === m ? 'filled' : 'outline'}
                                    color="cyan"
                                    style={monthFilter === m ? { background: CYAN, color: '#083344' } : undefined}
                                >
                                    M{m}
                                </Badge>
                            </UnstyledButton>
                        ))}
                    </Group>

                    {groupedByMonth.length === 0 ? (
                        <Paper p="xl" withBorder radius="md" ta="center">
                            <FileCheck size={32} color="#94A3B8" style={{ margin: '0 auto 8px' }} />
                            <Title order={4} c="dimmed">No courses found</Title>
                            <Text size="sm" c="dimmed">No courses match this filter.</Text>
                        </Paper>
                    ) : (
                        <Stack gap="xl">
                            {groupedByMonth.map(([month, cards]) => (
                                <Box key={month}>
                                    <Text fw={800} size="sm" c="dark.5" tt="uppercase" mb="sm">
                                        Month {month}
                                    </Text>
                                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="md">
                                        {cards.map((card) => {
                                            const isLoading = actionLoadingId === card.key;
                                            return (
                                                <Paper key={card.key} p="md" className="cpd-course-card" withBorder radius="md">
                                                    <Box>
                                                        <Group justify="space-between" align="flex-start" mb="xs">
                                                            <Badge
                                                                variant="light"
                                                                color="indigo"
                                                                size="xs"
                                                                radius="sm"
                                                                leftSection={<BookOpen size={11} />}
                                                                fw={700}
                                                            >
                                                                {`Month ${card.month}`}
                                                            </Badge>

                                                            {card.completed ? (
                                                                <Badge
                                                                    variant="filled"
                                                                    color="teal"
                                                                    size="xs"
                                                                    radius="sm"
                                                                    leftSection={<CheckCircle2 size={12} strokeWidth={2.4} />}
                                                                    fw={700}
                                                                >
                                                                    Completed
                                                                </Badge>
                                                            ) : (
                                                                <Tooltip label="Course is not completed in live records. Estimated date is +15–20 days from enrolment.">
                                                                    <Badge
                                                                        variant="light"
                                                                        color="orange"
                                                                        size="xs"
                                                                        radius="sm"
                                                                        leftSection={<Clock size={12} strokeWidth={2.2} />}
                                                                        fw={700}
                                                                    >
                                                                        Not Completed
                                                                    </Badge>
                                                                </Tooltip>
                                                            )}
                                                        </Group>

                                                        <Group gap="xs" align="flex-start" wrap="nowrap" mt={6} mb={4}>
                                                            <ThemeIcon
                                                                size={32}
                                                                radius="md"
                                                                variant="light"
                                                                color={card.completed ? 'teal' : 'blue'}
                                                                style={{ flexShrink: 0, marginTop: 2 }}
                                                            >
                                                                <Award size={16} />
                                                            </ThemeIcon>
                                                            <Box style={{ minWidth: 0, flex: 1 }}>
                                                                <Title
                                                                    order={5}
                                                                    fw={800}
                                                                    size={13.5}
                                                                    c="#0f172a"
                                                                    lineClamp={2}
                                                                    style={{ lineHeight: 1.35 }}
                                                                >
                                                                    {card.title}
                                                                </Title>
                                                            </Box>
                                                        </Group>

                                                        <Group gap={6} align="center" mt={6} mb="xs">
                                                            <Building2 size={13} color="#64748b" />
                                                            <Text size="xs" c="#64748b" fw={600}>
                                                                Provider:{' '}
                                                                {(card.provider || 'ILC') === 'ILC' ? (
                                                                    <Tooltip label="Inspire London College">
                                                                        <Text component="span" fw={700} c="#1e293b">
                                                                            ILC
                                                                        </Text>
                                                                    </Tooltip>
                                                                ) : (
                                                                    <Text component="span" fw={700} c="#1e293b">
                                                                        {card.provider}
                                                                    </Text>
                                                                )}
                                                            </Text>
                                                        </Group>

                                                        <Box
                                                            p="xs"
                                                            mb="sm"
                                                            style={{
                                                                background: 'rgba(241, 245, 249, 0.75)',
                                                                borderRadius: 12,
                                                                border: '1px solid rgba(226, 232, 240, 0.8)',
                                                            }}
                                                        >
                                                            <Group justify="space-between" align="center">
                                                                <Group gap={5}>
                                                                    <Calendar
                                                                        size={13}
                                                                        color={card.completed ? '#10B981' : '#0284c7'}
                                                                    />
                                                                    <Text size="xs" fw={700} c="#475569">
                                                                        {card.completed ? 'Completion Date:' : 'Estimated Date:'}
                                                                    </Text>
                                                                </Group>
                                                                <Text
                                                                    size="xs"
                                                                    fw={800}
                                                                    c={card.completed ? '#059669' : '#0284c7'}
                                                                >
                                                                    {card.displayDate || '—'}
                                                                </Text>
                                                            </Group>
                                                            {card.isEstimatedDate && (
                                                                <Text size="10px" c="#94a3b8" fw={600} mt={2}>
                                                                    (+{card.offsetDays} days from enrolment)
                                                                </Text>
                                                            )}
                                                        </Box>
                                                    </Box>

                                                    <Group gap="xs" mt="xs">
                                                        <Button
                                                            variant="filled"
                                                            color="blue"
                                                            size="xs"
                                                            radius="md"
                                                            style={{ flex: 1, fontWeight: 700, boxShadow: '0 3px 10px rgba(2, 132, 199, 0.25)' }}
                                                            leftSection={<Eye size={14} />}
                                                            loading={isLoading}
                                                            onClick={() => void handleViewCertificate(card)}
                                                        >
                                                            View
                                                        </Button>
                                                        <Button
                                                            variant="outline"
                                                            color="blue"
                                                            size="xs"
                                                            radius="md"
                                                            style={{ flex: 1, fontWeight: 700 }}
                                                            leftSection={<Download size={14} />}
                                                            loading={isLoading}
                                                            onClick={() => void handleDownloadCertificate(card)}
                                                        >
                                                            Download
                                                        </Button>
                                                    </Group>
                                                </Paper>
                                            );
                                        })}
                                    </SimpleGrid>
                                </Box>
                            ))}
                        </Stack>
                    )}
                </Tabs.Panel>

                <Tabs.Panel value="inhouse">
                    <InHouseTrainingTab profile={profileForInHouse} canEdit={canEditInHouse()} />
                </Tabs.Panel>
            </Tabs>

            <Modal
                opened={!!viewer}
                onClose={() => {
                    if (viewer?.url) URL.revokeObjectURL(viewer.url);
                    setViewer(null);
                }}
                title={
                    <Group gap="xs">
                        <FileCheck size={20} color="#1EBAF2" />
                        <Text fw={700} size="md">
                            Certificate Preview: {viewer?.title || 'Certificate'}
                        </Text>
                    </Group>
                }
                size="85%"
                radius="md"
                styles={{
                    body: { height: '80vh', padding: 0, display: 'flex', flexDirection: 'column' },
                    header: { borderBottom: '1px solid #E2E8F0', padding: '12px 20px' },
                }}
            >
                {viewer?.url ? (
                    <iframe
                        title={viewer.title}
                        src={viewer.url}
                        style={{ width: '100%', height: '100%', border: 'none', flex: 1 }}
                    />
                ) : null}
            </Modal>
        </Box>
    );
}

export default TrainingOverviewDetailPage;
