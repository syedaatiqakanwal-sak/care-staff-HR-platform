import {
    Box,
    Title,
    Text,
    SimpleGrid,
    Paper,
    Group,
    Stack,
    Container,
    ThemeIcon,
    UnstyledButton,
    Button,
    RingProgress,
    Modal,
    Select,
    TextInput,
    Textarea,
    Tooltip,
} from '@mantine/core';
import {
    Users,
    UserCheck,
    FileBarChart,
    Shield,
    Plane,
    GraduationCap,
    Eye,
    Star,
    Calendar,
    ClipboardList,
    UserPlus,
    Upload,
    Mail,
    Info,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { notifications } from '@mantine/notifications';
import { DocumentUploadForm } from './documents/DocumentUploadForm';
import api from '../utils/api';

const BRAND_GREEN = '#139639';
const BRAND_BLUE = '#267FBA';

type HrStats = {
    totalUsers: number;
    totalActive: number;
    newStarters: number;
    staffOnShadow: number;
    dbsExpiringSoon: number;
    dbsDeclarationDue: number;
    shareCodeExpiring: number;
    visaExpiringSoon: number;
    trainingDue: number;
    reviewsDue: number;
    supervisionsDue: number;
    appraisalsDue: number;
    staffCompliancePercentage: number;
    fullyCompliantStaff?: number;
};

type MetricTile = {
    key: string;
    label: string;
    field: keyof HrStats;
    filter: string;
    icon: typeof Users;
    gradient: string;
    shadow: string;
    /** When set, card navigates here instead of staff directory filter. */
    href?: string;
};

const METRIC_TILES: MetricTile[] = [
    { key: 'total', label: 'Total Staff', field: 'totalUsers', filter: '', icon: Users, gradient: `linear-gradient(145deg, ${BRAND_BLUE} 0%, #0e4f78 100%)`, shadow: 'rgba(38, 127, 186, 0.28)' },
    { key: 'active', label: 'Total Active', field: 'totalActive', filter: 'active', icon: UserCheck, gradient: `linear-gradient(145deg, ${BRAND_GREEN} 0%, #0e7a2d 100%)`, shadow: 'rgba(19, 150, 57, 0.28)' },
    { key: 'new', label: 'New Starters', field: 'newStarters', filter: 'new_starters', icon: Star, gradient: `linear-gradient(145deg, ${BRAND_BLUE} 0%, #1d6a9e 100%)`, shadow: 'rgba(38, 127, 186, 0.28)' },
    { key: 'shadow', label: 'On Shadow', field: 'staffOnShadow', filter: 'on_shadow', icon: Eye, gradient: `linear-gradient(145deg, #1a9b4a 0%, ${BRAND_BLUE} 100%)`, shadow: 'rgba(19, 150, 57, 0.24)' },
    { key: 'dbs', label: 'DBS Expiring', field: 'dbsExpiringSoon', filter: 'dbs_expiring', icon: Shield, gradient: `linear-gradient(145deg, ${BRAND_BLUE} 0%, #155f8f 100%)`, shadow: 'rgba(38, 127, 186, 0.28)', href: '/dashboard/dbs/analytics' },
    { key: 'dbs-declaration', label: 'DBS Declaration Due', field: 'dbsDeclarationDue', filter: 'dbs_declaration_due', icon: Shield, gradient: `linear-gradient(145deg, ${BRAND_GREEN} 0%, #0a5c24 100%)`, shadow: 'rgba(19, 150, 57, 0.28)', href: '/dashboard/dbs/analytics' },
    { key: 'share-code', label: 'Share Code Expiring', field: 'shareCodeExpiring', filter: 'share_code_expiring', icon: Shield, gradient: `linear-gradient(145deg, #2f89c4 0%, ${BRAND_BLUE} 100%)`, shadow: 'rgba(38, 127, 186, 0.26)', href: '/dashboard/rtw/analytics' },
    { key: 'visa', label: 'Visa Expiring', field: 'visaExpiringSoon', filter: 'visa_expiring', icon: Plane, gradient: `linear-gradient(145deg, #18a34a 0%, ${BRAND_GREEN} 100%)`, shadow: 'rgba(19, 150, 57, 0.26)', href: '/dashboard/reports?report=visa-expiry' },
    { key: 'training', label: 'Training Due', field: 'trainingDue', filter: 'training_due', icon: GraduationCap, gradient: `linear-gradient(145deg, ${BRAND_BLUE} 0%, ${BRAND_GREEN} 100%)`, shadow: 'rgba(38, 127, 186, 0.24)' },
    { key: 'reviews', label: 'Reviews Due', field: 'reviewsDue', filter: 'reviews_due', icon: ClipboardList, gradient: `linear-gradient(145deg, ${BRAND_GREEN} 0%, #167a3a 100%)`, shadow: 'rgba(19, 150, 57, 0.28)', href: '/dashboard/schedules' },
    { key: 'supervisions', label: 'Supervisions Due', field: 'supervisionsDue', filter: 'supervisions_due', icon: Users, gradient: `linear-gradient(145deg, ${BRAND_BLUE} 0%, #1a628f 100%)`, shadow: 'rgba(38, 127, 186, 0.28)', href: '/dashboard/schedules' },
    { key: 'appraisals', label: 'Appraisals Due', field: 'appraisalsDue', filter: 'appraisals_due', icon: Calendar, gradient: `linear-gradient(145deg, ${BRAND_GREEN} 0%, ${BRAND_BLUE} 100%)`, shadow: 'rgba(19, 150, 57, 0.24)', href: '/dashboard/schedules' },
];

const QUICK_ACTIONS = [
    { key: 'add-employee', label: 'Add New Employee', icon: UserPlus, to: '/dashboard/staff?add=1' },
    { key: 'upload-document', label: 'Upload Document', icon: Upload },
    { key: 'schedule-review', label: 'Schedule Review', icon: ClipboardList },
    { key: 'schedule-supervision', label: 'Schedule Supervision', icon: Users },
    { key: 'schedule-appraisal', label: 'Schedule Appraisal', icon: Calendar },
    { key: 'send-reference', label: 'Send Reference Request', icon: Mail },
    { key: 'create-appraisal', label: 'Create Appraisal', icon: ClipboardList },
    { key: 'compliance-report', label: 'Generate Compliance Report', icon: FileBarChart },
];

type StaffOption = {
    value: string;
    label: string;
    startDate: string | null;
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

type RawStaffProfile = {
    user?: { id?: string };
    firstName?: string;
    lastName?: string;
    ilccsNumber?: string;
    lcaNumber?: string;
    startDate?: string | null;
};

export const DashboardView = () => {
    const [data, setData] = useState<HrStats>({
        totalUsers: 0,
        totalActive: 0,
        newStarters: 0,
        staffOnShadow: 0,
        dbsExpiringSoon: 0,
        dbsDeclarationDue: 0,
        shareCodeExpiring: 0,
        visaExpiringSoon: 0,
        trainingDue: 0,
        reviewsDue: 0,
        supervisionsDue: 0,
        appraisalsDue: 0,
        staffCompliancePercentage: 0,
        fullyCompliantStaff: 0,
    });
    const [loading, setLoading] = useState(true);
    const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
    const [staffLoading, setStaffLoading] = useState(false);
    const navigate = useNavigate();

    const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
    const [scheduleModalTitle, setScheduleModalTitle] = useState('Schedule Review');
    const [scheduleType, setScheduleType] = useState<'review' | 'supervision' | 'appraisal'>('review');
    const [scheduleSubType, setScheduleSubType] = useState('');
    const [scheduleStaffId, setScheduleStaffId] = useState<string | null>(null);
    const [scheduleDate, setScheduleDate] = useState('');
    const [scheduleNotes, setScheduleNotes] = useState('');
    const [submittingSchedule, setSubmittingSchedule] = useState(false);

    const [uploadModalOpen, setUploadModalOpen] = useState(false);
    const [uploadStaffId, setUploadStaffId] = useState<string | null>(null);

    const [referenceModalOpen, setReferenceModalOpen] = useState(false);
    const [referenceStaffId, setReferenceStaffId] = useState<string | null>(null);

    const [complianceModalOpen, setComplianceModalOpen] = useState(false);
    const [complianceMode, setComplianceMode] = useState<'organisation' | 'staff'>('organisation');
    const [complianceStaffId, setComplianceStaffId] = useState<string | null>(null);
    const [generatingCompliance, setGeneratingCompliance] = useState(false);

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const response = await api.get('/api/v1/dashboard/hr-stats');
                setData(response.data);
            } catch (error: unknown) {
                console.error('Failed to fetch HR dashboard stats', error);
            } finally {
                setLoading(false);
            }
        };
        fetchDashboardData();
    }, []);

    const loadStaffOptions = async () => {
        if (staffOptions.length > 0 || staffLoading) return;
        setStaffLoading(true);
        try {
            // Quick-action pickers just need a name list, so a single large page is enough
            // without pulling profile pictures or paging through the whole staff table.
            const response = await api.get('/api/v1/staff', { params: { page: 1, limit: 200 } });
            const payload = response.data;
            const rows: RawStaffProfile[] = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
            const options: StaffOption[] = rows
                .map((p: RawStaffProfile) => {
                    const userId = p.user?.id;
                    if (!userId) return null;
                    const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || p.firstName || 'Staff';
                    const lcacs = p.lcaNumber || p.ilccsNumber || 'N/A';
                    const startMatch = p.startDate ? String(p.startDate).match(/^(\d{4}-\d{2}-\d{2})/) : null;
                    return { value: userId, label: `${fullName} (${lcacs})`, startDate: startMatch ? startMatch[1] : null };
                })
                .filter(Boolean) as StaffOption[];
            setStaffOptions(options);
        } catch {
            notifications.show({ title: 'Error', message: 'Failed to load staff list', color: 'red' });
        } finally {
            setStaffLoading(false);
        }
    };

    const handleQuickAction = async (actionKey: string, to?: string) => {
        if (actionKey === 'add-employee') {
            navigate(to || '/dashboard/staff?add=1');
            return;
        }

        if (actionKey === 'schedule-review' || actionKey === 'schedule-supervision' || actionKey === 'schedule-appraisal' || actionKey === 'create-appraisal') {
            await loadStaffOptions();
            const nextType = actionKey.includes('supervision') ? 'supervision' : actionKey.includes('appraisal') ? 'appraisal' : 'review';
            setScheduleModalTitle(
                actionKey === 'create-appraisal'
                    ? 'Create Appraisal'
                    : `Schedule ${nextType.charAt(0).toUpperCase()}${nextType.slice(1)}`,
            );
            setScheduleType(nextType);
            setScheduleSubType(
                nextType === 'review'
                    ? '2nd Month'
                    : nextType === 'appraisal'
                      ? '1st Year Appraisal'
                      : '1st Year 6th Month',
            );
            setScheduleStaffId(null);
            setScheduleDate('');
            setScheduleNotes('');
            setScheduleModalOpen(true);
            return;
        }

        if (actionKey === 'upload-document') {
            await loadStaffOptions();
            setUploadStaffId(null);
            setUploadModalOpen(true);
            return;
        }

        if (actionKey === 'send-reference') {
            await loadStaffOptions();
            setReferenceStaffId(null);
            setReferenceModalOpen(true);
            return;
        }

        if (actionKey === 'compliance-report') {
            await loadStaffOptions();
            setComplianceMode('organisation');
            setComplianceStaffId(null);
            setComplianceModalOpen(true);
            return;
        }
    };

    const suggestScheduleDate = (staffId: string | null, subType: string) => {
        const months = SCHEDULE_INTERVAL_MONTHS[subType];
        const startDate = staffOptions.find((option) => option.value === staffId)?.startDate;
        if (!months || !startDate) return;
        setScheduleDate(addMonthsToDate(startDate, months));
    };

    const submitSchedule = async () => {
        if (!scheduleStaffId || !scheduleDate || !scheduleSubType) {
            notifications.show({ title: 'Missing fields', message: 'Please select staff, type, and date', color: 'red' });
            return;
        }
        const selected = staffOptions.find((s) => s.value === scheduleStaffId);
        const staffName = selected?.label?.split(' (')[0] || 'Staff member';
        setSubmittingSchedule(true);
        try {
            await api.post(`/api/v1/staff/${scheduleStaffId}/review-forms`, {
                formType: scheduleType,
                formSubType: scheduleSubType,
                staffName,
                dateOfReview: scheduleDate,
                documentationComments: scheduleNotes || '',
            });
            notifications.show({ title: 'Saved', message: `${scheduleType} scheduled successfully`, color: 'green' });
            setScheduleModalOpen(false);
        } catch (error: unknown) {
            const msg = axios.isAxiosError(error) ? error.response?.data?.message || 'Failed to save form' : 'Failed to save form';
            notifications.show({ title: 'Error', message: String(msg), color: 'red' });
        } finally {
            setSubmittingSchedule(false);
        }
    };

    const generateComplianceReport = async () => {
        if (complianceMode === 'staff' && !complianceStaffId) {
            notifications.show({ title: 'Missing staff', message: 'Select a staff member', color: 'red' });
            return;
        }
        setGeneratingCompliance(true);
        try {
            const url =
                complianceMode === 'organisation'
                    ? '/api/v1/reports/hr/compliance/organisation'
                    : `/api/v1/reports/hr/compliance/staff/${complianceStaffId}`;
            const res = await api.get(url, {
                responseType: 'blob',
            });
            const fileUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
            const a = document.createElement('a');
            a.href = fileUrl;
            a.download =
                complianceMode === 'organisation'
                    ? 'compliance-organisation-report.pdf'
                    : `compliance-staff-${complianceStaffId}.pdf`;
            a.click();
            URL.revokeObjectURL(fileUrl);
            setComplianceModalOpen(false);
        } catch (error: unknown) {
            const msg = axios.isAxiosError(error) ? error.response?.data?.message || 'Failed to generate report' : 'Failed to generate report';
            notifications.show({ title: 'Error', message: String(msg), color: 'red' });
        } finally {
            setGeneratingCompliance(false);
        }
    };

    const complianceLabel =
        data.staffCompliancePercentage >= 85
            ? 'Good'
            : data.staffCompliancePercentage >= 60
              ? 'Fair'
              : 'Needs attention';

    return (
        <Box
            className="compliance-dashboard"
            style={{
                height: '100%',
                maxHeight: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                animation: 'fadeIn 0.45s ease-out',
            }}
        >
            <style>{`
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(8px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .compliance-dashboard .metric-tile {
                    min-height: 82px;
                }
                .compliance-dashboard .metric-tile .mantine-Paper-root {
                    min-height: 82px;
                }
                .compliance-dashboard .metric-tile:hover .mantine-Paper-root {
                    transform: translateY(-1px);
                }
                .compliance-dashboard .metrics-grid {
                    align-content: start;
                }
                .compliance-dashboard .lower-grid {
                    flex: 1 1 auto;
                    min-height: 0;
                    align-content: stretch;
                    align-items: stretch;
                }
                .compliance-dashboard .lower-grid > * {
                    height: 100%;
                    min-height: 0;
                }
            `}</style>
            <Container
                size="xl"
                p={0}
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    overflow: 'hidden',
                }}
            >
                <Group justify="space-between" align="flex-start" wrap="wrap" style={{ flexShrink: 0, marginBottom: 0 }}>
                    <Box style={{ minWidth: 0 }}>
                        <Group align="center" gap={6} mb={2}>
                            <ThemeIcon variant="light" size={22} radius="md" color="brandGreen.6">
                                <Users size={12} />
                            </ThemeIcon>
                            <Text fw={700} c="brandGreen.6" tt="uppercase" style={{ letterSpacing: '0.5px', fontSize: 11 }}>
                                HR Command Centre
                            </Text>
                        </Group>
                        <Title order={1} fw={900} c="dark.4" style={{ letterSpacing: '-0.4px', lineHeight: 1.15, fontSize: '1.5rem' }}>
                            Compliance Dashboard
                        </Title>
                        <Text c="dimmed" mt={2} maw={620} lineClamp={1} style={{ fontSize: 12 }}>
                            Workforce compliance at a glance. Click a metric to open the staff directory with that filter applied.
                        </Text>
                    </Box>
                    <Button
                        component={Link}
                        to="/dashboard/reports"
                        variant="light"
                        color="brandGreen.6"
                        size="xs"
                        leftSection={<FileBarChart size={14} />}
                        style={{ flexShrink: 0 }}
                    >
                        All Reports
                    </Button>
                </Group>

                <SimpleGrid
                    className="metrics-grid"
                    cols={{ base: 2, sm: 3, md: 4, lg: 6 }}
                    spacing={10}
                    style={{ flexShrink: 0 }}
                >
                    {METRIC_TILES.map((tile) => {
                        const Icon = tile.icon;
                        const value = Number(data[tile.field] ?? 0);
                        const tileLabel =
                            tile.key === 'new' ? (
                                <Tooltip
                                    label="Staff members within their first 90 days (based on job start date, or account created date if start date is missing)."
                                    multiline
                                    w={260}
                                    withArrow
                                >
                                    <Group gap={4} wrap="nowrap">
                                        <Text
                                            fw={800}
                                            tt="uppercase"
                                            c="white"
                                            lineClamp={2}
                                            style={{ lineHeight: 1.2, opacity: 0.95, fontSize: 10, letterSpacing: '0.04em' }}
                                        >
                                            {tile.label}
                                        </Text>
                                        <Info size={11} color="rgba(255,255,255,0.9)" />
                                    </Group>
                                </Tooltip>
                            ) : (
                                <Text
                                    fw={800}
                                    tt="uppercase"
                                    c="white"
                                    lineClamp={2}
                                    style={{ lineHeight: 1.2, opacity: 0.95, fontSize: 10, letterSpacing: '0.04em' }}
                                >
                                    {tile.label}
                                </Text>
                            );
                        return (
                            <UnstyledButton
                                key={tile.key}
                                className="metric-tile"
                                onClick={() => {
                                    if (tile.href) {
                                        navigate(tile.href);
                                        return;
                                    }
                                    navigate(
                                        tile.key === 'training'
                                            ? '/dashboard/training-overview'
                                            : `/dashboard/staff?filter=${tile.filter}`,
                                    );
                                }}
                                style={{ width: '100%', height: '100%', minHeight: 0, cursor: 'pointer' }}
                            >
                                <Paper
                                    px={14}
                                    py={10}
                                    radius="md"
                                    h="100%"
                                    style={{
                                        background: tile.gradient,
                                        color: '#ffffff',
                                        boxShadow: `0 4px 14px ${tile.shadow}`,
                                        transition: 'transform 0.15s ease',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'space-between',
                                        minHeight: 82,
                                    }}
                                >
                                    <Group justify="space-between" align="flex-start" gap={4} wrap="nowrap">
                                        {tileLabel}
                                        <ThemeIcon
                                            size={18}
                                            radius="sm"
                                            color="white"
                                            variant="white"
                                            style={{ color: BRAND_GREEN, flexShrink: 0 }}
                                        >
                                            <Icon size={11} />
                                        </ThemeIcon>
                                    </Group>
                                    <Title
                                        order={2}
                                        fw={900}
                                        c="white"
                                        style={{ lineHeight: 1, fontSize: '1.8rem' }}
                                    >
                                        {loading ? '—' : value}
                                    </Title>
                                </Paper>
                            </UnstyledButton>
                        );
                    })}
                </SimpleGrid>

                <SimpleGrid
                    className="lower-grid"
                    cols={{ base: 1, md: 2 }}
                    spacing={10}
                    style={{ flex: 1, minHeight: 0, height: '100%' }}
                >
                    <Paper
                        p={16}
                        radius="lg"
                        h="100%"
                        style={{
                            background: `linear-gradient(145deg, #4AA3D8 0%, ${BRAND_BLUE} 48%, #1a5f8a 100%)`,
                            color: 'white',
                            boxShadow: '0 10px 40px rgba(38, 127, 186, 0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            height: '100%',
                            minHeight: 0,
                        }}
                    >
                        <Group justify="space-between" align="center" wrap="nowrap" gap="md" w="100%">
                            <Stack gap={4} style={{ minWidth: 0 }}>
                                <Group gap={6} wrap="nowrap">
                                    <Text fw={700} tt="uppercase" opacity={0.8} style={{ fontSize: 11 }}>
                                        Staff Compliance
                                    </Text>
                                    <Tooltip
                                        label="Average compliance score across active staff. Each person scores up to 100 from five equal checks: DBS, visa/right to work, training, references, and policies. Fully compliant means all five checks pass."
                                        multiline
                                        w={280}
                                        withArrow
                                    >
                                        <Info size={13} color="rgba(255,255,255,0.9)" style={{ cursor: 'help' }} />
                                    </Tooltip>
                                </Group>
                                <Title order={2} fw={900} style={{ lineHeight: 1.1, fontSize: '1.6rem' }}>
                                    {complianceLabel}
                                </Title>
                                <Text opacity={0.9} maw={340} style={{ fontSize: 12 }}>
                                    Average score {data.staffCompliancePercentage}% ·{' '}
                                    {data.fullyCompliantStaff ?? 0} of {data.totalActive || data.totalUsers} fully compliant
                                </Text>
                            </Stack>
                            <RingProgress
                                size={78}
                                thickness={8}
                                roundCaps
                                sections={[{ value: data.staffCompliancePercentage, color: 'white' }]}
                                label={
                                    <Text c="white" fw={900} ta="center" size="sm">
                                        {data.staffCompliancePercentage}%
                                    </Text>
                                }
                                rootColor="rgba(255, 255, 255, 0.2)"
                            />
                        </Group>
                    </Paper>

                    <Paper
                        p={12}
                        radius="lg"
                        h="100%"
                        withBorder
                        style={{
                            background: '#ffffff',
                            borderColor: 'rgba(19, 150, 57, 0.18)',
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            height: '100%',
                            minHeight: 0,
                            position: 'relative',
                            overflow: 'hidden',
                        }}
                    >
                        <Box
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                height: 3,
                                background: `linear-gradient(90deg, ${BRAND_GREEN} 0%, ${BRAND_BLUE} 100%)`,
                            }}
                        />
                        <Group justify="space-between" align="center" mb={6} mt={2} style={{ flexShrink: 0 }}>
                            <Text fw={800} c="dark.4" style={{ fontSize: 14 }}>
                                Quick Actions
                            </Text>
                            <Text c="dimmed" fw={600} style={{ fontSize: 11 }}>
                                {QUICK_ACTIONS.length} shortcuts
                            </Text>
                        </Group>
                        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing={6} style={{ flex: 1, minHeight: 0, alignContent: 'stretch' }}>
                            {QUICK_ACTIONS.map((action) => {
                                const Icon = action.icon;
                                return (
                                    <UnstyledButton
                                        key={action.label}
                                        onClick={() => void handleQuickAction(action.key, action.to)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            width: '100%',
                                            height: '100%',
                                            minHeight: 0,
                                            padding: '10px 14px',
                                            borderRadius: 10,
                                            background: 'linear-gradient(135deg, rgba(19,150,57,0.06) 0%, rgba(38,127,186,0.06) 100%)',
                                            border: '1px solid rgba(19, 150, 57, 0.12)',
                                            transition: 'background 0.15s ease, border-color 0.15s ease, transform 0.15s ease',
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(19,150,57,0.12) 0%, rgba(38,127,186,0.1) 100%)';
                                            e.currentTarget.style.borderColor = 'rgba(19, 150, 57, 0.28)';
                                            e.currentTarget.style.transform = 'translateY(-1px)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = 'linear-gradient(135deg, rgba(19,150,57,0.06) 0%, rgba(38,127,186,0.06) 100%)';
                                            e.currentTarget.style.borderColor = 'rgba(19, 150, 57, 0.12)';
                                            e.currentTarget.style.transform = 'translateY(0)';
                                        }}
                                    >
                                        <Box
                                            style={{
                                                width: 26,
                                                height: 26,
                                                borderRadius: 7,
                                                flexShrink: 0,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                background: `linear-gradient(145deg, ${BRAND_GREEN} 0%, ${BRAND_BLUE} 100%)`,
                                                color: '#ffffff',
                                                boxShadow: '0 2px 6px rgba(19, 150, 57, 0.2)',
                                            }}
                                        >
                                            <Icon size={12} strokeWidth={2.2} />
                                        </Box>
                                        <Text
                                            fw={700}
                                            c="dark.4"
                                            style={{ lineHeight: 1.25, whiteSpace: 'normal', fontSize: 13 }}
                                        >
                                            {action.label}
                                        </Text>
                                    </UnstyledButton>
                                );
                            })}
                        </SimpleGrid>
                    </Paper>
                </SimpleGrid>
            </Container>

            <Modal
                opened={scheduleModalOpen}
                onClose={() => setScheduleModalOpen(false)}
                title={scheduleModalTitle}
                centered
            >
                <Stack>
                    <Select
                        label="Staff member"
                        placeholder="Select staff"
                        data={staffOptions}
                        value={scheduleStaffId}
                        onChange={(value) => {
                            setScheduleStaffId(value);
                            suggestScheduleDate(value, scheduleSubType);
                        }}
                        searchable
                        disabled={staffLoading}
                    />
                    <TextInput
                        label="Date"
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.currentTarget.value)}
                    />
                    <Select
                        label="Type"
                        value={scheduleSubType}
                        onChange={(v) => {
                            const next = v || '';
                            setScheduleSubType(next);
                            suggestScheduleDate(scheduleStaffId, next);
                        }}
                        data={
                            scheduleType === 'review'
                                ? [
                                      { value: '2nd Month', label: '2nd Month Review' },
                                      { value: '3rd Month', label: '3rd Month Review' },
                                      { value: '4th Month', label: '4th Month Review' },
                                      { value: '6 Month', label: '6 Month Review' },
                                      { value: '8 Month', label: '8 Month Review' },
                                      { value: '9 Month', label: '9 Month Review' },
                                      { value: '10 Month', label: '10 Month Review' },
                                      { value: 'General Employment Progress Review', label: 'General Employment Progress Review' },
                                  ]
                                : scheduleType === 'appraisal'
                                  ? [
                                        { value: '1st Year Appraisal', label: 'Annual Appraisal Performance Form 1' },
                                        { value: 'Second Year Appraisal', label: 'Annual Appraisal Performance Form 2' },
                                        { value: 'Appraisal Form 3', label: 'Annual Appraisal Performance Form 3 - Objectives' },
                                        { value: 'Appraisal Form 3 Self Review', label: 'Annual Appraisal Performance Form 3 - Self Review' },
                                        { value: 'Appraisal Form 4', label: 'Annual Appraisal Performance Form 4 - Objectives' },
                                        { value: 'Appraisal Form 4 Self Review', label: 'Annual Appraisal Performance Form 4 - Self Review' },
                                    ]
                                  : [
                                        { value: '1st Year 6th Month', label: '1st Year 6th Month Supervision' },
                                        { value: '2nd Year 6th Month', label: '2nd Year 6th Month Supervision' },
                                    ]
                        }
                    />
                    <Textarea
                        label="Notes / details"
                        value={scheduleNotes}
                        onChange={(e) => setScheduleNotes(e.currentTarget.value)}
                        minRows={3}
                    />
                    <Group justify="flex-end">
                        <Button variant="default" onClick={() => setScheduleModalOpen(false)} disabled={submittingSchedule}>
                            Cancel
                        </Button>
                        <Button color="brandGreen.6" onClick={submitSchedule} loading={submittingSchedule} disabled={submittingSchedule}>
                            {submittingSchedule ? 'Saving...' : 'Save'}
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            <Modal
                opened={uploadModalOpen}
                onClose={() => setUploadModalOpen(false)}
                title="Upload Document"
                centered
                size="lg"
            >
                <Stack>
                    <Select
                        label="Staff member"
                        placeholder="Select staff"
                        data={staffOptions}
                        value={uploadStaffId}
                        onChange={setUploadStaffId}
                        searchable
                        disabled={staffLoading}
                    />
                    {uploadStaffId && (
                        <DocumentUploadForm
                            targetUserId={uploadStaffId}
                            onUploaded={() => {
                                notifications.show({ title: 'Uploaded', message: 'Document uploaded successfully', color: 'green' });
                                setUploadModalOpen(false);
                            }}
                        />
                    )}
                </Stack>
            </Modal>

            <Modal
                opened={referenceModalOpen}
                onClose={() => setReferenceModalOpen(false)}
                title="Send Reference Request"
                centered
            >
                <Stack>
                    <Select
                        label="Staff member"
                        placeholder="Select staff"
                        data={staffOptions}
                        value={referenceStaffId}
                        onChange={setReferenceStaffId}
                        searchable
                        disabled={staffLoading}
                    />
                    <Group justify="flex-end">
                        <Button variant="default" onClick={() => setReferenceModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            color="brandGreen.6"
                            onClick={() => {
                                if (!referenceStaffId) return;
                                setReferenceModalOpen(false);
                                navigate(`/dashboard/staff/${referenceStaffId}?tab=personal-details&section=references`);
                            }}
                        >
                            Open Reference Flow
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            <Modal
                opened={complianceModalOpen}
                onClose={() => setComplianceModalOpen(false)}
                title="Generate Compliance Report"
                centered
            >
                <Stack>
                    <Select
                        label="Report mode"
                        data={[
                            { value: 'organisation', label: 'Whole organisation' },
                            { value: 'staff', label: 'Per person' },
                        ]}
                        value={complianceMode}
                        onChange={(v) => setComplianceMode((v as 'organisation' | 'staff') || 'organisation')}
                    />
                    {complianceMode === 'staff' && (
                        <Select
                            label="Staff member"
                            placeholder="Select staff"
                            data={staffOptions}
                            value={complianceStaffId}
                            onChange={setComplianceStaffId}
                            searchable
                            disabled={staffLoading}
                        />
                    )}
                    <Group justify="flex-end">
                        <Button variant="default" onClick={() => setComplianceModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button color="brandBlue.6" loading={generatingCompliance} onClick={generateComplianceReport}>
                            Generate PDF
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </Box>
    );
};
