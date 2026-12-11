import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Badge,
    Box,
    Button,
    Center,
    Group,
    Loader,
    Paper,
    Progress,
    SimpleGrid,
    Stack,
    Text,
    Title,
} from '@mantine/core';
import { GraduationCap, Home, Users } from 'lucide-react';
import api from '../utils/api';
import { employmentStatusLabel } from '../utils/employmentStatus';

type TrainingCounts = {
    total: number;
    completed: number;
    pending: number;
};

type TrainingOverviewStaff = {
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    ilccsNumber: string;
    employmentStatus: string;
    standard: TrainingCounts;
    inhouse: TrainingCounts;
};

const HEADER_BG = '#0a1628';
const GREEN = '#16a34a';
const GREEN_ALT = '#10b981';
const CYAN = '#06b6d4';
const PENDING_ORANGE = '#f97316';
const CARD_BORDER = '#e5e7eb';

function initials(firstName: string, lastName: string): string {
    const a = (firstName || '').trim().charAt(0);
    const b = (lastName || '').trim().charAt(0);
    const value = `${a}${b}`.toUpperCase();
    return value || '?';
}

function displayName(row: TrainingOverviewStaff): string {
    return [row.firstName, row.lastName].filter(Boolean).join(' ').trim() || 'Staff';
}

function progressPercent(completed: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((completed / total) * 100));
}

function ProgressSection({
    title,
    counts,
}: {
    title: string;
    counts: TrainingCounts;
}) {
    const pct = progressPercent(counts.completed, counts.total);
    return (
        <Box>
            <Text size="xs" fw={800} c="dark.6" tt="uppercase" mb={6} style={{ letterSpacing: '0.4px' }}>
                {title}
            </Text>
            <Progress
                value={pct}
                size="md"
                radius="xl"
                mb={8}
                styles={{
                    root: { background: '#e5e7eb' },
                    section: { background: `linear-gradient(90deg, ${GREEN} 0%, ${GREEN_ALT} 100%)` },
                }}
            />
            <Group gap="md" wrap="wrap">
                <Text size="sm" c="dark.6" fw={600}>
                    ✅ Completed: {counts.completed}
                </Text>
                <Text size="sm" fw={600} c={PENDING_ORANGE}>
                    ⏳ Pending: {counts.pending}
                </Text>
            </Group>
        </Box>
    );
}

export function TrainingOverviewPage() {
    const navigate = useNavigate();
    const [rows, setRows] = useState<TrainingOverviewStaff[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            setError(null);
            try {
                const res = await api.get('/api/v1/dashboard/training-overview');
                if (!cancelled) {
                    setRows(Array.isArray(res.data) ? res.data : []);
                }
            } catch (err) {
                console.error('Failed to load training overview', err);
                if (!cancelled) {
                    setError('Failed to load training overview.');
                    setRows([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const totals = useMemo(() => {
        const totalStaff = rows.length;
        const stdPending = rows.reduce((sum, r) => sum + (r.standard?.pending || 0), 0);
        const inhousePending = rows.reduce((sum, r) => sum + (r.inhouse?.pending || 0), 0);
        return { totalStaff, stdPending, inhousePending };
    }, [rows]);

    const headerTiles = [
        {
            key: 'total',
            label: 'Total Staff',
            value: totals.totalStaff,
            icon: Users,
            gradient: `linear-gradient(145deg, #267FBA 0%, #0e4f78 100%)`,
            shadow: 'rgba(38, 127, 186, 0.28)',
        },
        {
            key: 'std',
            label: 'Std Pending',
            value: totals.stdPending,
            icon: GraduationCap,
            gradient: `linear-gradient(145deg, ${GREEN} 0%, #0e7a2d 100%)`,
            shadow: 'rgba(22, 163, 74, 0.28)',
        },
        {
            key: 'inhouse',
            label: 'In-House Pending',
            value: totals.inhousePending,
            icon: Home,
            gradient: `linear-gradient(145deg, ${PENDING_ORANGE} 0%, #ea580c 100%)`,
            shadow: 'rgba(249, 115, 22, 0.28)',
        },
    ];

    return (
        <Box style={{ minHeight: '100%' }}>
            <Box
                px={{ base: 'md', md: 'xl' }}
                py="lg"
                style={{
                    background: HEADER_BG,
                    color: '#fff',
                    borderRadius: 16,
                    marginBottom: 20,
                }}
            >
                <Title order={1} size={28} fw={900} mb={4} style={{ letterSpacing: '-0.4px' }}>
                    🎓 TRAINING OVERVIEW
                </Title>
                <Text size="sm" c="gray.4" mb="lg" maw={720}>
                    Live Standard and In-House training progress for every active staff member.
                </Text>

                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                    {headerTiles.map((tile) => {
                        const Icon = tile.icon;
                        return (
                            <Paper
                                key={tile.key}
                                px="md"
                                py="sm"
                                radius="md"
                                style={{
                                    background: tile.gradient,
                                    color: '#fff',
                                    boxShadow: `0 4px 14px ${tile.shadow}`,
                                    minHeight: 88,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                <Group justify="space-between" align="flex-start" wrap="nowrap">
                                    <Text size="xs" fw={800} tt="uppercase" style={{ opacity: 0.95 }}>
                                        {tile.label}
                                    </Text>
                                    <Icon size={18} />
                                </Group>
                                <Text fw={900} style={{ fontSize: 28, lineHeight: 1.1 }}>
                                    {tile.value}
                                </Text>
                            </Paper>
                        );
                    })}
                </SimpleGrid>
            </Box>

            {loading ? (
                <Center h={240}>
                    <Loader color="brandGreen.6" />
                </Center>
            ) : error ? (
                <Paper p="xl" radius="md" withBorder>
                    <Text c="red.7" ta="center">{error}</Text>
                </Paper>
            ) : rows.length === 0 ? (
                <Paper p="xl" radius="md" withBorder>
                    <Text c="dimmed" ta="center">No active staff found.</Text>
                </Paper>
            ) : (
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
                    {rows.map((row) => (
                        <Paper
                            key={row.userId}
                            p="md"
                            radius="md"
                            style={{
                                background: '#fff',
                                border: `1px solid ${CARD_BORDER}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 14,
                                position: 'relative',
                                minHeight: 320,
                            }}
                        >
                            <Group align="flex-start" wrap="nowrap" gap="sm">
                                <Box
                                    style={{
                                        width: 48,
                                        height: 48,
                                        borderRadius: '50%',
                                        background: `linear-gradient(145deg, ${GREEN} 0%, ${CYAN} 100%)`,
                                        color: '#fff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontWeight: 800,
                                        fontSize: 16,
                                        flexShrink: 0,
                                    }}
                                >
                                    {initials(row.firstName, row.lastName)}
                                </Box>
                                <Box style={{ minWidth: 0, flex: 1 }}>
                                    <Text fw={800} size="md" lineClamp={1} c="dark.8">
                                        {displayName(row)}
                                    </Text>
                                    <Badge
                                        mt={4}
                                        size="sm"
                                        radius="sm"
                                        variant="filled"
                                        style={{ background: CYAN, color: '#083344' }}
                                    >
                                        {row.ilccsNumber || 'N/A'}
                                    </Badge>
                                    <Text size="xs" c="dimmed" mt={6} lineClamp={1}>
                                        {row.email}
                                    </Text>
                                </Box>
                            </Group>

                            <Stack gap="md" style={{ flex: 1 }}>
                                <ProgressSection title="Standard Training" counts={row.standard} />
                                <ProgressSection title="In-House Training" counts={row.inhouse} />
                            </Stack>

                            <Box style={{ position: 'relative', paddingBottom: 28 }}>
                                <Button
                                    fullWidth
                                    radius="md"
                                    fw={700}
                                    onClick={() => navigate(`/dashboard/training-overview/${row.userId}`)}
                                    style={{
                                        background: GREEN,
                                        color: '#fff',
                                    }}
                                    styles={{
                                        root: {
                                            '&:hover': { background: '#15803d' },
                                        },
                                    }}
                                >
                                    View Details →
                                </Button>
                                <Badge
                                    size="sm"
                                    radius="sm"
                                    variant="light"
                                    color="teal"
                                    style={{ position: 'absolute', bottom: 0, right: 0 }}
                                >
                                    {employmentStatusLabel(row.employmentStatus || 'ACTIVE')}
                                </Badge>
                            </Box>
                        </Paper>
                    ))}
                </SimpleGrid>
            )}
        </Box>
    );
}

export default TrainingOverviewPage;
