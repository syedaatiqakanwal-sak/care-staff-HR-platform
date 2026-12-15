import { useState, useEffect, useCallback } from 'react';
import {
    Container, Paper, Title, Text, Table, Badge,
    Card, SimpleGrid, Button, Group, Box, Loader,
    Center, Alert, Select, Pagination
} from '@mantine/core';
import {
    Shield, CheckCircle, Clock, AlertTriangle,
    RefreshCw, FileCheck
} from 'lucide-react';
import axios from 'axios';

interface DbsAnalytics {
    total: number;
    updateServiceEnrolled: number;
    expiringIn30Days: number;
    expiringIn90Days: number;
    expired: number;
    noRenewalDate: number;
    missingDbs: number;
}

interface DbsRecord {
    id: string;
    staffId: string;
    staffName: string;
    dbsNumber: string;
    dbsCertificateNumber: string | null;
    issueDate: string | null;
    renewalDate: string | null;
    lastDeclarationDate: string | null;
    nextDeclarationDate: string | null;
    updateServiceStatus: boolean;
    enrolledDate: string | null;
}

interface MissingDbsStaff {
    staffId: string;
    userId: string | null;
    staffName: string;
    lcaNumber: string | null;
}

const RECORDS_PAGE_SIZE = 100;

const DbsAnalyticsPage = () => {
    const [analytics, setAnalytics] = useState<DbsAnalytics | null>(null);
    const [records, setRecords] = useState<DbsRecord[]>([]);
    const [missingStaff, setMissingStaff] = useState<MissingDbsStaff[]>([]);
    const [recordsPage, setRecordsPage] = useState(1);
    const [recordsTotalPages, setRecordsTotalPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<string | null>(null);

    const fetchAllStaffPages = async (headers: { Authorization: string }) => {
        const limit = 200;
        const first = await axios.get('/api/v1/staff', { headers, params: { page: 1, limit } });
        const payload = first.data;
        const isPaginated = payload && typeof payload === 'object' && Array.isArray(payload.data);
        let rows: any[] = isPaginated ? payload.data : Array.isArray(payload) ? payload : [];
        const totalPages = isPaginated ? Number(payload.meta?.totalPages) || 1 : 1;
        if (isPaginated && totalPages > 1) {
            const rest = await Promise.all(
                Array.from({ length: totalPages - 1 }, (_, i) =>
                    axios
                        .get('/api/v1/staff', { headers, params: { page: i + 2, limit } })
                        .then((r) => (Array.isArray(r.data?.data) ? r.data.data : [])),
                ),
            );
            rest.forEach((batch) => {
                rows = rows.concat(batch);
            });
        }
        return rows;
    };

    const resolveMissingDbsStaff = async (
        headers: { Authorization: string },
        dbsRecords: DbsRecord[],
    ): Promise<MissingDbsStaff[]> => {
        try {
            const missingRes = await axios.get('/api/v1/documents/dbs/analytics/missing', { headers });
            if (Array.isArray(missingRes.data)) return missingRes.data;
        } catch {
            // Older API builds omit this route — derive the list from staff + DBS records.
        }

        const staffRows = await fetchAllStaffPages(headers);
        const withDbs = new Set(dbsRecords.map((r) => r.staffId).filter(Boolean));
        // Also collect every DBS staffId across pages when the current page is incomplete.
        try {
            const allDbsRes = await axios.get('/api/v1/documents/dbs/analytics/all', {
                headers,
                params: { page: 1, limit: 200 },
            });
            const allPayload = allDbsRes.data;
            const allRows: DbsRecord[] = Array.isArray(allPayload?.data)
                ? allPayload.data
                : Array.isArray(allPayload)
                  ? allPayload
                  : dbsRecords;
            allRows.forEach((r) => {
                if (r.staffId) withDbs.add(r.staffId);
            });
            const totalPages = Math.max(1, Number(allPayload?.meta?.totalPages) || 1);
            if (totalPages > 1) {
                const extra = await Promise.all(
                    Array.from({ length: totalPages - 1 }, (_, i) =>
                        axios
                            .get('/api/v1/documents/dbs/analytics/all', {
                                headers,
                                params: { page: i + 2, limit: 200 },
                            })
                            .then((r) => (Array.isArray(r.data?.data) ? r.data.data : [])),
                    ),
                );
                extra.flat().forEach((r: DbsRecord) => {
                    if (r.staffId) withDbs.add(r.staffId);
                });
            }
        } catch {
            // Keep whatever staffIds we already have from the visible page.
        }

        return staffRows
            .filter((p) => {
                const role = p?.user?.role;
                const isStaffRole = !role || role === 'STAFF';
                const status = (p?.employmentStatus || 'ACTIVE').toString().toUpperCase();
                const isActive = status === 'ACTIVE';
                const hasProfileId = Boolean(p?.id);
                const missingDbs = hasProfileId && !withDbs.has(p.id);
                return isStaffRole && isActive && missingDbs;
            })
            .map((p) => ({
                staffId: p.id as string,
                userId: (p.user?.id as string) || null,
                staffName: `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unknown',
                lcaNumber: (p.lcaNumber || p.ilccsNumber || null) as string | null,
            }))
            .sort((a, b) => a.staffName.localeCompare(b.staffName, 'en-GB'));
    };

    const fetchData = useCallback(async (page = 1) => {
        setLoading(true);
        setError(null);
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };
            const [analyticsRes, recordsRes] = await Promise.all([
                axios.get('/api/v1/documents/dbs/analytics', { headers }),
                axios.get('/api/v1/documents/dbs/analytics/all', {
                    headers,
                    params: { page, limit: RECORDS_PAGE_SIZE },
                }),
            ]);

            // Backend returns { data, meta } for paginated records; tolerate a legacy bare array too.
            const payload = recordsRes.data;
            let pageRecords: DbsRecord[] = [];
            if (payload && Array.isArray(payload.data)) {
                pageRecords = payload.data;
                setRecordsTotalPages(Math.max(1, Number(payload.meta?.totalPages) || 1));
            } else {
                pageRecords = Array.isArray(payload) ? payload : [];
                setRecordsTotalPages(1);
            }
            setRecords(pageRecords);

            const missing = await resolveMissingDbsStaff(headers, pageRecords);
            setMissingStaff(missing);

            const analyticsData = analyticsRes.data || {};
            setAnalytics({
                ...analyticsData,
                missingDbs:
                    typeof analyticsData.missingDbs === 'number'
                        ? analyticsData.missingDbs
                        : missing.length,
            });
            setRecordsPage(page);
        } catch {
            setError('Failed to load DBS analytics data.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData(1);
    }, [fetchData]);

    const formatDate = (dateStr: string | null) => {
        if (!dateStr) return '';
        return new Date(dateStr).toLocaleDateString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric'
        });
    };

    const getExpiryStatus = (renewalDate: string | null) => {
        if (!renewalDate) return { label: 'No Date', color: 'gray' };
        const today = new Date();
        const renewal = new Date(renewalDate);
        const daysLeft = Math.ceil(
            (renewal.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (daysLeft < 0) return { label: 'Expired', color: 'red' };
        if (daysLeft <= 30) return { label: `${daysLeft}d left`, color: 'red' };
        if (daysLeft <= 90) return { label: `${daysLeft}d left`, color: 'orange' };
        return { label: 'Valid', color: 'green' };
    };

    const filteredRecords = records.filter(r => {
        if (!statusFilter) return true;
        const status = getExpiryStatus(r.renewalDate);
        if (statusFilter === 'expired') return status.label === 'Expired';
        if (statusFilter === 'expiring30') return status.color === 'red' && status.label !== 'Expired';
        if (statusFilter === 'expiring90') return status.color === 'orange';
        if (statusFilter === 'enrolled') return r.updateServiceStatus;
        if (statusFilter === 'valid') return status.color === 'green';
        return true;
    });

    if (loading) {
        return (
            <Center h={400}>
                <Loader color="green" />
            </Center>
        );
    }

    return (
        <Container size="xl" py="md">
            <Group justify="space-between" mb="lg">
                <Box>
                    <Title order={2}>DBS Analytics Dashboard</Title>
                    <Text c="dimmed" size="sm">
                        Track and manage DBS records across all staff
                    </Text>
                </Box>
                <Button
                    leftSection={<RefreshCw size={16} />}
                    variant="light"
                    color="green"
                    onClick={() => fetchData(recordsPage)}
                >
                    Refresh
                </Button>
            </Group>

            {error && (
                <Alert color="red" mb="md">{error}</Alert>
            )}

            {analytics && (
                <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md" mb="lg">
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <FileCheck size={24} color="#2e7d32" />
                            <Box>
                                <Text size="xs" c="dimmed">Total DBS Records</Text>
                                <Title order={3}>{analytics.total}</Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <CheckCircle size={24} color="#2e7d32" />
                            <Box>
                                <Text size="xs" c="dimmed">Update Service Enrolled</Text>
                                <Title order={3}>{analytics.updateServiceEnrolled}</Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <AlertTriangle size={24} color="#f44336" />
                            <Box>
                                <Text size="xs" c="dimmed">Expired</Text>
                                <Title order={3} c="red">{analytics.expired}</Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <Clock size={24} color="#ff9800" />
                            <Box>
                                <Text size="xs" c="dimmed">Expiring in 30 Days</Text>
                                <Title order={3} c="orange">
                                    {analytics.expiringIn30Days}
                                </Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <Clock size={24} color="#ff9800" />
                            <Box>
                                <Text size="xs" c="dimmed">Expiring in 90 Days</Text>
                                <Title order={3} c="orange">
                                    {analytics.expiringIn90Days}
                                </Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card withBorder p="md" radius="md">
                        <Group>
                            <Shield size={24} color="#9e9e9e" />
                            <Box>
                                <Text size="xs" c="dimmed">No Renewal Date Set</Text>
                                <Title order={3} c="dimmed">
                                    {analytics.noRenewalDate}
                                </Title>
                            </Box>
                        </Group>
                    </Card>
                    <Card
                        withBorder
                        p="md"
                        radius="md"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                            document.getElementById('missing-dbs-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                    >
                        <Group>
                            <AlertTriangle size={24} color="#c62828" />
                            <Box>
                                <Text size="xs" c="dimmed">Missing DBS</Text>
                                <Title order={3} c="red">
                                    {analytics.missingDbs ?? missingStaff.length}
                                </Title>
                            </Box>
                        </Group>
                    </Card>
                </SimpleGrid>
            )}

            <Paper withBorder radius="md" p="md">
                <Group justify="space-between" mb="md">
                    <Title order={4}>All DBS Records</Title>
                    <Select
                        placeholder="Filter by status"
                        clearable
                        value={statusFilter}
                        onChange={setStatusFilter}
                        data={[
                            { value: 'expired', label: 'Expired' },
                            { value: 'expiring30', label: 'Expiring in 30 days' },
                            { value: 'expiring90', label: 'Expiring in 90 days' },
                            { value: 'enrolled', label: 'Update Service Enrolled' },
                            { value: 'valid', label: 'Valid' },
                        ]}
                        w={{ base: '100%', sm: 220 }}
                    />
                </Group>

                <Table.ScrollContainer minWidth={900}>
                <Table striped highlightOnHover>
                    <Table.Thead>
                        <Table.Tr>
                            <Table.Th>Staff Name</Table.Th>
                            <Table.Th>DBS Number</Table.Th>
                            <Table.Th>Issue Date</Table.Th>
                            <Table.Th>Renewal Date</Table.Th>
                            <Table.Th>Last Declaration</Table.Th>
                            <Table.Th>Next Declaration</Table.Th>
                            <Table.Th>Update Service</Table.Th>
                            <Table.Th>Status</Table.Th>
                        </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                        {filteredRecords.length === 0 ? (
                            <Table.Tr>
                                <Table.Td colSpan={8} ta="center">
                                    <Text c="dimmed" py="md">
                                        No DBS records found
                                    </Text>
                                </Table.Td>
                            </Table.Tr>
                        ) : (
                            filteredRecords.map((record) => {
                                const status = getExpiryStatus(record.renewalDate);
                                return (
                                    <Table.Tr key={record.id}>
                                        <Table.Td fw={500}>
                                            {record.staffName}
                                        </Table.Td>
                                        <Table.Td>
                                            {record.dbsNumber || ''}
                                        </Table.Td>
                                        <Table.Td>
                                            {formatDate(record.issueDate)}
                                        </Table.Td>
                                        <Table.Td>
                                            {formatDate(record.renewalDate)}
                                        </Table.Td>
                                        <Table.Td>
                                            {formatDate(record.lastDeclarationDate)}
                                        </Table.Td>
                                        <Table.Td>
                                            {formatDate(record.nextDeclarationDate)}
                                        </Table.Td>
                                        <Table.Td>
                                            <Badge
                                                color={record.updateServiceStatus
                                                    ? 'green' : 'gray'}
                                                size="sm"
                                            >
                                                {record.updateServiceStatus
                                                    ? 'Enrolled' : 'No'}
                                            </Badge>
                                        </Table.Td>
                                        <Table.Td>
                                            <Badge
                                                color={status.color}
                                                size="sm"
                                            >
                                                {status.label}
                                            </Badge>
                                        </Table.Td>
                                    </Table.Tr>
                                );
                            })
                        )}
                    </Table.Tbody>
                </Table>
                </Table.ScrollContainer>
                {recordsTotalPages > 1 && (
                    <Group justify="center" mt="md">
                        <Pagination
                            value={recordsPage}
                            onChange={(p) => fetchData(p)}
                            total={recordsTotalPages}
                        />
                    </Group>
                )}
            </Paper>

            <Paper withBorder radius="md" p="md" mt="lg" id="missing-dbs-list">
                <Title order={4} mb="md">Staff Missing DBS</Title>
                <Table.ScrollContainer minWidth={500}>
                    <Table striped highlightOnHover>
                        <Table.Thead>
                            <Table.Tr>
                                <Table.Th>Staff Name</Table.Th>
                                <Table.Th>Staff Number</Table.Th>
                                <Table.Th>Status</Table.Th>
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {missingStaff.length === 0 ? (
                                <Table.Tr>
                                    <Table.Td colSpan={3} ta="center">
                                        <Text c="dimmed" py="md">
                                            No active staff are missing a DBS record
                                        </Text>
                                    </Table.Td>
                                </Table.Tr>
                            ) : (
                                missingStaff.map((staff) => (
                                    <Table.Tr key={staff.staffId}>
                                        <Table.Td fw={500}>{staff.staffName}</Table.Td>
                                        <Table.Td>{staff.lcaNumber || ''}</Table.Td>
                                        <Table.Td>
                                            <Badge color="red" size="sm">
                                                Missing DBS
                                            </Badge>
                                        </Table.Td>
                                    </Table.Tr>
                                ))
                            )}
                        </Table.Tbody>
                    </Table>
                </Table.ScrollContainer>
            </Paper>
        </Container>
    );
};

export default DbsAnalyticsPage;
