import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Avatar,
    Badge,
    Box,
    Button,
    Container,
    Group,
    Modal,
    Paper,
    SimpleGrid,
    Skeleton,
    Stack,
    Text,
    TextInput,
    ThemeIcon,
    Title,
} from '@mantine/core';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import axios from 'axios';
import { ChevronRight, Search, UserPlus, Users } from 'lucide-react';
import { AddStaffModal } from './AddStaffModal';
import { useRole } from '../hooks/useRole';
import api from '../utils/api';
import { fetchAuthorizedImageObjectUrl } from '../utils/authImage';
import { employmentStatusLabel } from '../utils/employmentStatus';

const BRAND_GREEN = '#139639';
const PAGE_SIZE = 12;

const METRIC_FILTER_LABELS: Record<string, string> = {
    active: 'Total Active',
    new_starters: 'New starters (last 90 days)',
    on_shadow: 'ON SHADOW',
    dbs_expiring: 'DBS Expiring',
    dbs_declaration_due: 'DBS Declaration Due',
    missing_dbs: 'Missing DBS',
    share_code_expiring: 'Share Code Expiring',
    visa_expiring: 'Visa Expiring',
    training_due: 'Training Due',
    reviews_due: 'Reviews Due',
    supervisions_due: 'Supervisions Due',
    appraisals_due: 'Appraisals Due',
};

type StaffMember = {
    id: string;
    firstName: string;
    lastName: string;
    middleName?: string;
    email: string;
    department?: string;
    ilccsNumber?: string;
    lcaNumber?: string;
    profilePicture?: string | null;
    employmentStatus?: string;
    isActive: boolean;
    kind?: 'archived' | 'no_profile';
};

type RawStaffProfile = {
    user?: { id: string; email: string; isActive?: boolean };
    firstName: string;
    lastName: string;
    middleName?: string;
    department?: string;
    ilccsNumber?: string;
    lcaNumber?: string;
    profilePicture?: string | null;
    employmentStatus?: string;
};

function staffDisplayName(s: StaffMember) {
    return [s.firstName, s.lastName].filter(Boolean).join(' ').trim() || (s.firstName || '').trim() || 'Staff';
}

function fullName(s: StaffMember) {
    return [s.firstName, s.middleName, s.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || staffDisplayName(s);
}

function displayId(s: StaffMember) {
    return s.lcaNumber || s.ilccsNumber || 'N/A';
}

export const StaffDirectoryPage = ({ searchQuery = '' }: { searchQuery?: string }) => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const listFilter = searchParams.get('filter') || '';
    const addOpen = searchParams.get('add') === '1';

    const [staff, setStaff] = useState<StaffMember[]>([]);
    const [filterUserIds, setFilterUserIds] = useState<Set<string> | null>(null);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(addOpen);
    const [localSearch, setLocalSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusTab, setStatusTab] = useState<string>('all');
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [profilePictureUrls, setProfilePictureUrls] = useState<Record<string, string>>({});
    const [archivedRows, setArchivedRows] = useState<StaffMember[]>([]);
    const [archiveTarget, setArchiveTarget] = useState<StaffMember | null>(null);
    const [restoreTarget, setRestoreTarget] = useState<StaffMember | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
    const [confirmName, setConfirmName] = useState('');
    const [archiving, setArchiving] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const { canMutate, isStrictAdmin } = useRole();
    const currentUserId = localStorage.getItem('userId') || '';

    // Tracks staff ids we've already requested a profile picture for (or are ineligible),
    // so re-renders don't keep re-issuing the same picture request.
    const fetchedPictureIdsRef = useRef<Set<string>>(new Set());
    // All object URLs ever created, revoked only on unmount to avoid invalidating
    // images that are still being displayed.
    const pictureObjectUrlsRef = useRef<string[]>([]);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(localSearch.trim()), 300);
        return () => clearTimeout(t);
    }, [localSearch]);

    // Keep page search box in sync when the header search drives navigation/filtering.
    useEffect(() => {
        const q = searchQuery.trim();
        if (q && q !== localSearch.trim()) {
            setLocalSearch(q);
        }
    }, [searchQuery]);

    const fetchStaff = useCallback(async () => {
        setLoading(true);
        try {
            const limit = 200;
            const res = await api.get('/api/v1/staff', { params: { page: 1, limit } });
            const payload = res.data;
            const isPaginated = payload && typeof payload === 'object' && Array.isArray(payload.data);
            // Tolerate the legacy bare-array response shape as well as the new { data, meta } shape.
            let rawRows: RawStaffProfile[] = isPaginated ? payload.data : Array.isArray(payload) ? payload : [];
            const totalPages = isPaginated ? Number(payload.meta?.totalPages) || 1 : 1;

            if (isPaginated && totalPages > 1) {
                const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
                const batches = await Promise.all(
                    remainingPages.map((page) =>
                        api
                            .get('/api/v1/staff', { params: { page, limit } })
                            .then((r) => (Array.isArray(r.data?.data) ? r.data.data : [])),
                    ),
                );
                batches.forEach((b) => {
                    rawRows = rawRows.concat(b);
                });
            }

            const rows: StaffMember[] = rawRows
                .map(
                    (p: RawStaffProfile) => ({
                        id: p.user?.id ?? '',
                        firstName: p.firstName,
                        lastName: p.lastName,
                        middleName: p.middleName,
                        email: p.user?.email ?? '',
                        department: p.department,
                        ilccsNumber: p.ilccsNumber,
                        lcaNumber: p.lcaNumber,
                        // Only request the profile-picture endpoint when the DB actually has a stored profilePicture path.
                        // Otherwise the backend correctly returns 404 and the browser logs become noisy.
                        profilePicture: p.profilePicture && p.user?.id
                            ? `/api/v1/staff/${p.user.id}/profile-picture?v=${encodeURIComponent(
                                  String(p.profilePicture).split('/').pop() || String(Date.now()),
                              )}`
                            : null,
                        employmentStatus: p.employmentStatus,
                        isActive: p.user?.isActive !== false,
                    }),
                )
                .filter((r: StaffMember) => r.id);
            setStaff(rows);
            // New staff list means previous picture fetches/urls are no longer relevant.
            fetchedPictureIdsRef.current = new Set();
            pictureObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
            pictureObjectUrlsRef.current = [];
            setProfilePictureUrls({});
        } catch (err) {
            console.error('Failed to load staff list', err);
            setStaff([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStaff();
    }, [fetchStaff]);

    // Revoke all created object URLs only when the component unmounts.
    useEffect(() => {
        const urlsRef = pictureObjectUrlsRef;
        return () => {
            urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    useEffect(() => {
        setModalOpen(addOpen);
    }, [addOpen]);

    useEffect(() => {
        if (!listFilter) {
            setFilterUserIds(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const res = await api.get('/api/v1/dashboard/hr-stats');
                const ids = new Set<string>(
                    (res.data?.users || [])
                        .filter((u: { filters?: string[] }) =>
                            (u.filters || []).includes(listFilter),
                        )
                        .map((u: { id: string }) => u.id),
                );
                if (!cancelled) setFilterUserIds(ids);
            } catch {
                if (!cancelled) setFilterUserIds(new Set());
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [listFilter]);

    const loadArchived = useCallback(async () => {
        try {
            const res = await api.get('/api/v1/staff/archived');
            const rows = Array.isArray(res.data?.data) ? res.data.data : [];
            setArchivedRows(
                rows.map((row: StaffMember) => ({
                    ...row,
                    isActive: row.isActive !== false,
                })),
            );
        } catch {
            setArchivedRows([]);
        }
    }, []);

    useEffect(() => {
        void loadArchived();
    }, [loadArchived]);

    const directoryStaff = useMemo(
        () => staff.filter((s) => s.employmentStatus !== 'LEAVER'),
        [staff],
    );

    const counts = useMemo(() => {
        const active = directoryStaff.filter((s) => s.isActive).length;
        const inactive = directoryStaff.filter((s) => !s.isActive).length;
        const archived = archivedRows.length;
        // All count includes archived; All list still excludes archived (Archived tab only)
        const directory = active + inactive;
        const total = directory + archived;
        return { total, directory, active, inactive, archived };
    }, [directoryStaff, archivedRows]);

    const combinedSearch = debouncedSearch || searchQuery.trim().toLowerCase();

    const filteredStaff = useMemo(() => {
        const q = combinedSearch.toLowerCase();
        return directoryStaff.filter((s) => {
            if (filterUserIds && !filterUserIds.has(s.id)) return false;
            if (statusTab === 'active' && !s.isActive) return false;
            if (statusTab === 'inactive' && s.isActive) return false;
            if (!q) return true;
            const hay = `${fullName(s)} ${s.email} ${displayId(s)} ${s.department || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [directoryStaff, combinedSearch, filterUserIds, statusTab]);

    const filteredArchived = useMemo(() => {
        const q = combinedSearch.toLowerCase();
        return archivedRows.filter((s) => {
            if (!q) return true;
            const hay = `${fullName(s)} ${s.email} ${displayId(s)} ${s.department || ''}`.toLowerCase();
            return hay.includes(q);
        });
    }, [archivedRows, combinedSearch]);

    const listed = useMemo(() => {
        if (statusTab === 'archived') return filteredArchived;
        // All / Active / Inactive — never include archived staff
        return filteredStaff;
    }, [statusTab, filteredStaff, filteredArchived]);

    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [combinedSearch, statusTab, listFilter]);

    const visibleStaff = useMemo(
        () => listed.slice(0, visibleCount),
        [listed, visibleCount],
    );
    const hasMore = visibleCount < listed.length;

    // Stable key of visible rows that need a picture. Do NOT depend on a fresh
    // array identity from .slice() every render — that cancelled in-flight blob
    // fetches after marking ids as done, so pictures never appeared until refresh.
    const visiblePictureKey = useMemo(
        () =>
            visibleStaff
                .filter((m) => m.profilePicture)
                .map((m) => `${m.id}@${m.profilePicture}`)
                .join('|'),
        [visibleStaff],
    );

    // Only fetch profile pictures for the rows currently visible on screen, with a small
    // concurrency cap, instead of an unbounded Promise.all across the whole staff list.
    useEffect(() => {
        const toFetch = visibleStaff.filter(
            (m) => m.profilePicture && !fetchedPictureIdsRef.current.has(m.id),
        );
        if (toFetch.length === 0) return;

        let cancelled = false;
        const CONCURRENCY = 4;
        // Ids claimed by this effect run. On cancel, release any that did not finish
        // so a later run can retry. Only mark fetchedPictureIdsRef after success or
        // a definitive failure — never before the request completes.
        const claimedIds = new Set(toFetch.map((m) => m.id));
        const finishedIds = new Set<string>();

        (async () => {
            for (let i = 0; i < toFetch.length; i += CONCURRENCY) {
                if (cancelled) return;
                const batch = toFetch.slice(i, i + CONCURRENCY);
                const results = await Promise.all(
                    batch.map(async (member) => {
                        try {
                            const url = await fetchAuthorizedImageObjectUrl(
                                member.profilePicture as string,
                            );
                            if (!url) {
                                finishedIds.add(member.id);
                                fetchedPictureIdsRef.current.add(member.id);
                                return null;
                            }
                            if (cancelled) {
                                URL.revokeObjectURL(url);
                                return null;
                            }
                            finishedIds.add(member.id);
                            fetchedPictureIdsRef.current.add(member.id);
                            return { id: member.id, url };
                        } catch {
                            finishedIds.add(member.id);
                            fetchedPictureIdsRef.current.add(member.id);
                            return null;
                        }
                    }),
                );
                if (cancelled) {
                    results.forEach((r) => {
                        if (r) URL.revokeObjectURL(r.url);
                    });
                    return;
                }
                setProfilePictureUrls((prev) => {
                    const next = { ...prev };
                    results.forEach((r) => {
                        if (r) {
                            next[r.id] = r.url;
                            pictureObjectUrlsRef.current.push(r.url);
                        }
                    });
                    return next;
                });
            }
        })();

        return () => {
            cancelled = true;
            claimedIds.forEach((id) => {
                if (!finishedIds.has(id)) {
                    fetchedPictureIdsRef.current.delete(id);
                }
            });
        };
    }, [visiblePictureKey, visibleStaff]);

    const closeModal = () => {
        setModalOpen(false);
        if (searchParams.get('add')) {
            const next = new URLSearchParams(searchParams);
            next.delete('add');
            setSearchParams(next, { replace: true });
        }
    };

    const openModal = () => {
        setModalOpen(true);
        const next = new URLSearchParams(searchParams);
        next.set('add', '1');
        setSearchParams(next, { replace: true });
    };

    const clearListFilter = () => {
        const next = new URLSearchParams(searchParams);
        next.delete('filter');
        setSearchParams(next, { replace: true });
    };

    const personLabel = (member: StaffMember) => {
        const name = [member.firstName, member.middleName, member.lastName]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        return name || member.email;
    };

    const handleArchive = async () => {
        if (!archiveTarget) return;
        setArchiving(true);
        try {
            await api.post(`/api/v1/staff/${archiveTarget.id}/archive`);
            setArchiveTarget(null);
            await Promise.all([fetchStaff(), loadArchived()]);
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : 'Failed to archive staff member';
            notifications.show({
                title: 'Error',
                message: (Array.isArray(msg) ? msg.join(' ') : msg) || 'Failed to archive staff member',
                color: 'red',
            });
        } finally {
            setArchiving(false);
        }
    };

    const handleRestore = async () => {
        if (!restoreTarget) return;
        setRestoring(true);
        try {
            await api.post(`/api/v1/staff/${restoreTarget.id}/restore`);
            setRestoreTarget(null);
            await Promise.all([fetchStaff(), loadArchived()]);
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : 'Failed to restore staff member';
            notifications.show({
                title: 'Error',
                message: (Array.isArray(msg) ? msg.join(' ') : msg) || 'Failed to restore staff member',
                color: 'red',
            });
        } finally {
            setRestoring(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        if (confirmName.trim() !== personLabel(deleteTarget)) return;
        setDeleting(true);
        try {
            await api.delete(`/api/v1/staff/${deleteTarget.id}`);
            setDeleteTarget(null);
            setConfirmName('');
            await Promise.all([fetchStaff(), loadArchived()]);
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err) ? err.response?.data?.message : 'Failed to delete user';
            notifications.show({
                title: 'Error',
                message: (Array.isArray(msg) ? msg.join(' ') : msg) || 'Failed to delete user',
                color: 'red',
            });
        } finally {
            setDeleting(false);
        }
    };

    const statusTabs = [
        { label: `All (${counts.total})`, value: 'all' },
        { label: `Active (${counts.active})`, value: 'active' },
        { label: `Inactive (${counts.inactive})`, value: 'inactive' },
        { label: `Archived (${counts.archived})`, value: 'archived' },
    ];

    return (
        <Box style={{ padding: '12px 16px 24px', overflowX: 'hidden', overflowY: 'auto' }}>
            <style>{`
                .staff-directory-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
                    gap: 16px;
                    align-items: stretch;
                    overflow: visible;
                }
                .staff-status-tabs {
                    display: flex;
                    gap: 8px;
                    flex-wrap: wrap;
                }
                .staff-status-tab {
                    background: #f1f5f1;
                    border: 1px solid #d1e8d1;
                    border-radius: 20px;
                    padding: 6px 16px;
                    font-size: 13px;
                    font-weight: 500;
                    color: #444;
                    cursor: pointer;
                    font-family: inherit;
                    line-height: 1.3;
                    transition: background 0.15s ease, border-color 0.15s ease;
                }
                .staff-status-tab:hover {
                    background: #e2f0e2;
                    border-color: #2d7a4f;
                }
                .staff-status-tab[data-active="true"] {
                    background: #2d7a4f;
                    border: 1px solid #2d7a4f;
                    color: #ffffff;
                    font-weight: 600;
                }
                .staff-status-tab[data-active="true"]:hover {
                    background: #2d7a4f;
                    border-color: #2d7a4f;
                    color: #ffffff;
                }
            `}</style>
            <Container size="xl" p={0}>
                <Group justify="space-between" align="flex-end" mb={8} wrap="wrap">
                    <Box>
                        <Group align="center" gap="xs" mb={4}>
                            <ThemeIcon variant="light" size="md" radius="md" color="brandGreen.6">
                                <Users size={16} />
                            </ThemeIcon>
                            <Text fw={700} c="brandGreen.6" tt="uppercase" size="xs" style={{ letterSpacing: '0.5px' }}>
                                Team
                            </Text>
                        </Group>
                        <Title order={1} size={28} fw={900} c="dark.4">
                            Staff Directory
                            {!loading && (
                                <Text span c="dimmed" fw={700} size="lg" ml="sm">
                                    {(() => {
                                        const showAllTotal =
                                            statusTab === 'all' && !combinedSearch && !filterUserIds;
                                        const tabTotal =
                                            statusTab === 'active'
                                                ? counts.active
                                                : statusTab === 'inactive'
                                                  ? counts.inactive
                                                  : statusTab === 'archived'
                                                    ? counts.archived
                                                    : counts.directory;
                                        const shown = showAllTotal ? counts.total : listed.length;
                                        const ofSuffix =
                                            !showAllTotal &&
                                            statusTab !== 'archived' &&
                                            listed.length !== tabTotal
                                                ? ` of ${tabTotal}`
                                                : '';
                                        return `(${shown}${ofSuffix})`;
                                    })()}
                                </Text>
                            )}
                        </Title>
                    </Box>
                    <Button
                        color="brandGreen.6"
                        leftSection={<UserPlus size={18} />}
                        onClick={openModal}
                    >
                        Add Staff
                    </Button>
                </Group>

                <Box mb={6}>
                    <TextInput
                        placeholder="Search by name, staff number, or email…"
                        leftSection={<Search size={18} />}
                        value={localSearch}
                        onChange={(e) => setLocalSearch(e.currentTarget.value)}
                        size="md"
                        radius="md"
                        style={{ maxWidth: 480 }}
                        styles={{ root: { maxWidth: 480 } }}
                    />
                </Box>

                <Group justify="space-between" align="center" wrap="wrap" gap="sm" mb={12}>
                    <Box className="staff-status-tabs">
                        {statusTabs.map((tab) => (
                            <button
                                key={tab.value}
                                type="button"
                                className="staff-status-tab"
                                data-active={statusTab === tab.value}
                                onClick={() => setStatusTab(tab.value)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </Box>
                    {listFilter && (
                        <Group gap="xs">
                            <Badge size="lg" color="brandBlue.6" variant="light">
                                {METRIC_FILTER_LABELS[listFilter] || listFilter}
                            </Badge>
                            <Button variant="subtle" size="xs" onClick={clearListFilter}>
                                Clear filter
                            </Button>
                        </Group>
                    )}
                </Group>

                {loading ? (
                    <SimpleGrid cols={{ base: 2, sm: 3, lg: 4 }} spacing={16}>
                        {Array.from({ length: 8 }).map((_, i) => (
                            <Skeleton key={i} height={180} radius={12} />
                        ))}
                    </SimpleGrid>
                ) : visibleStaff.length > 0 ? (
                    <>
                        <Box className="staff-directory-grid">
                            {visibleStaff.map((member) => {
                                const name = member.kind === 'no_profile' ? member.email : staffDisplayName(member);
                                const initials = name
                                    .split(' ')
                                    .map((w) => w[0])
                                    .join('')
                                    .toUpperCase()
                                    .slice(0, 2);
                                const rawStatus = member.employmentStatus || 'ACTIVE';
                                const statusLabel =
                                    member.kind === 'no_profile'
                                        ? 'No profile'
                                        : member.kind === 'archived' || member.employmentStatus === 'LEAVER'
                                          ? 'Archived'
                                          : employmentStatusLabel(rawStatus);
                                const statusColor =
                                    member.kind === 'no_profile'
                                        ? 'gray'
                                        : member.kind === 'archived' || member.employmentStatus === 'LEAVER'
                                          ? 'gray'
                                          : rawStatus === 'ACTIVE'
                                            ? 'green'
                                            : rawStatus === 'ON_SHADOW'
                                              ? 'blue'
                                              : 'teal';

                                return (
                                    <Paper
                                        key={member.id}
                                        radius={12}
                                        style={{
                                            position: 'relative',
                                            background: '#ffffff',
                                            borderRadius: 12,
                                            padding: '16px 16px 0',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                                            border: 'none',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            height: '100%',
                                            minHeight: 180,
                                        }}
                                    >
                                        <Badge
                                            size="sm"
                                            variant="filled"
                                            color={statusColor}
                                            style={{
                                                position: 'absolute',
                                                top: 12,
                                                right: 12,
                                                fontWeight: 700,
                                                zIndex: 1,
                                            }}
                                        >
                                            {statusLabel}
                                        </Badge>
                                        {!member.isActive && member.kind !== 'archived' && member.kind !== 'no_profile' && (
                                            <Badge
                                                size="xs"
                                                color="gray"
                                                variant="light"
                                                style={{
                                                    position: 'absolute',
                                                    top: 36,
                                                    right: 12,
                                                    zIndex: 1,
                                                }}
                                            >
                                                Account inactive
                                            </Badge>
                                        )}

                                        <Box
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 12,
                                                height: 80,
                                                overflow: 'hidden',
                                                paddingRight: 88,
                                                flexShrink: 0,
                                            }}
                                        >
                                            <Box
                                                style={{
                                                    width: 56,
                                                    height: 56,
                                                    minWidth: 56,
                                                    minHeight: 56,
                                                    borderRadius: '50%',
                                                    overflow: 'hidden',
                                                    flexShrink: 0,
                                                }}
                                            >
                                                {profilePictureUrls[member.id] ? (
                                                    <img
                                                        src={profilePictureUrls[member.id]}
                                                        alt=""
                                                        style={{
                                                            width: '56px',
                                                            height: '56px',
                                                            minWidth: '56px',
                                                            minHeight: '56px',
                                                            maxWidth: '56px',
                                                            maxHeight: '56px',
                                                            objectFit: 'cover',
                                                            objectPosition: 'center top',
                                                            borderRadius: '50%',
                                                            flexShrink: 0,
                                                            display: 'block',
                                                        }}
                                                    />
                                                ) : (
                                                    <Avatar
                                                        size={56}
                                                        radius="xl"
                                                        style={{
                                                            width: '56px',
                                                            height: '56px',
                                                            minWidth: '56px',
                                                            minHeight: '56px',
                                                            maxWidth: '56px',
                                                            maxHeight: '56px',
                                                            borderRadius: '50%',
                                                            flexShrink: 0,
                                                            display: 'block',
                                                        }}
                                                        styles={{
                                                            root: {
                                                                width: '56px',
                                                                height: '56px',
                                                                minWidth: '56px',
                                                                minHeight: '56px',
                                                                maxWidth: '56px',
                                                                maxHeight: '56px',
                                                                borderRadius: '50%',
                                                                overflow: 'hidden',
                                                            },
                                                            placeholder: {
                                                                width: '56px',
                                                                height: '56px',
                                                                borderRadius: '50%',
                                                                color: BRAND_GREEN,
                                                                fontWeight: 800,
                                                                background: 'rgba(19, 150, 57, 0.1)',
                                                            },
                                                        }}
                                                    >
                                                        {initials}
                                                    </Avatar>
                                                )}
                                            </Box>
                                            <Box
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: 2,
                                                    minWidth: 0,
                                                    flex: 1,
                                                    overflow: 'hidden',
                                                }}
                                            >
                                                <Text
                                                    fw={700}
                                                    style={{
                                                        fontSize: 15,
                                                        color: '#111',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                        maxWidth: '100%',
                                                    }}
                                                >
                                                    {name}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 13,
                                                        color: '#555',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                        maxWidth: '100%',
                                                    }}
                                                >
                                                    {member.department?.trim() || 'Job type not set'}
                                                </Text>
                                                <Text
                                                    style={{
                                                        fontSize: 12,
                                                        color: '#888',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                        maxWidth: '100%',
                                                    }}
                                                >
                                                    Staff Number: {displayId(member)}
                                                </Text>
                                            </Box>
                                        </Box>

                                        <Box
                                            style={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 8,
                                                marginTop: 'auto',
                                                padding: '12px 0 16px',
                                            }}
                                        >
                                            {member.kind !== 'no_profile' ? (
                                                <Button
                                                    component={Link}
                                                    to={`/dashboard/staff/${member.id}`}
                                                    variant="outline"
                                                    color="brandGreen.6"
                                                    size="xs"
                                                    fullWidth
                                                    rightSection={<ChevronRight size={14} />}
                                                    styles={{
                                                        root: {
                                                            height: 36,
                                                            fontWeight: 700,
                                                            borderColor: BRAND_GREEN,
                                                            color: BRAND_GREEN,
                                                        },
                                                    }}
                                                >
                                                    View Profile
                                                </Button>
                                            ) : (
                                                <Box style={{ height: 36, flexShrink: 0 }} aria-hidden />
                                            )}
                                            {isStrictAdmin && canMutate && member.id !== currentUserId && statusTab !== 'archived' && (
                                                <Button
                                                    variant="filled"
                                                    size="xs"
                                                    color="red"
                                                    fullWidth
                                                    onClick={() => setArchiveTarget(member)}
                                                    styles={{
                                                        root: {
                                                            height: 36,
                                                            fontWeight: 700,
                                                        },
                                                    }}
                                                >
                                                    Archive
                                                </Button>
                                            )}
                                            {isStrictAdmin && canMutate && member.id !== currentUserId && member.kind === 'archived' && (
                                                <Button
                                                    variant="outline"
                                                    size="xs"
                                                    fullWidth
                                                    color="brandGreen.6"
                                                    onClick={() => setRestoreTarget(member)}
                                                    styles={{
                                                        root: {
                                                            height: 36,
                                                            fontWeight: 700,
                                                        },
                                                    }}
                                                >
                                                    Restore
                                                </Button>
                                            )}
                                            {isStrictAdmin && canMutate && member.id !== currentUserId && statusTab === 'archived' && (
                                                <Button
                                                    variant="filled"
                                                    size="xs"
                                                    color="red"
                                                    fullWidth
                                                    onClick={() => {
                                                        setConfirmName('');
                                                        setDeleteTarget(member);
                                                    }}
                                                    styles={{
                                                        root: {
                                                            height: 36,
                                                            fontWeight: 700,
                                                        },
                                                    }}
                                                >
                                                    Delete permanently
                                                </Button>
                                            )}
                                        </Box>
                                    </Paper>
                                );
                            })}
                        </Box>
                        {hasMore && (
                            <Group justify="center" mt="xl">
                                <Button
                                    variant="light"
                                    color="brandBlue.6"
                                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                                >
                                    Load more ({listed.length - visibleCount} remaining)
                                </Button>
                            </Group>
                        )}
                    </>
                ) : (
                    <Paper p={48} radius="lg" withBorder ta="center" bg="gray.0">
                        <ThemeIcon size={56} radius="xl" color="gray" variant="light" mb="md" mx="auto">
                            <Search size={28} />
                        </ThemeIcon>
                        <Title order={4} c="dimmed">
                            No staff found
                        </Title>
                        <Text c="dimmed" size="sm" mt={4}>
                            Try adjusting your search or filters.
                        </Text>
                    </Paper>
                )}
            </Container>

            <AddStaffModal
                opened={modalOpen}
                onClose={closeModal}
                onCreated={(userId) => {
                    closeModal();
                    fetchStaff();
                    if (userId) navigate(`/dashboard/staff/${userId}`);
                }}
            />

            <Modal
                opened={!!archiveTarget}
                onClose={() => !archiving && setArchiveTarget(null)}
                title="Archive staff member"
                centered
            >
                <Text size="sm">
                    Archive <strong>{archiveTarget ? personLabel(archiveTarget) : ''}</strong>? The record is kept and removed from the normal list. You can restore it from the Archived view.
                </Text>
                <Group justify="flex-end" mt="lg">
                    <Button variant="default" onClick={() => setArchiveTarget(null)} disabled={archiving}>
                        Cancel
                    </Button>
                    <Button color="red" loading={archiving} onClick={handleArchive}>
                        Archive
                    </Button>
                </Group>
            </Modal>

            <Modal
                opened={!!restoreTarget}
                onClose={() => !restoring && setRestoreTarget(null)}
                title="Restore staff member"
                centered
            >
                <Text size="sm">
                    Restore <strong>{restoreTarget ? personLabel(restoreTarget) : ''}</strong>? They will show in the directory again and can sign in.
                </Text>
                <Group justify="flex-end" mt="lg">
                    <Button variant="default" onClick={() => setRestoreTarget(null)} disabled={restoring}>
                        Cancel
                    </Button>
                    <Button color="brandGreen.6" loading={restoring} onClick={handleRestore}>
                        Restore
                    </Button>
                </Group>
            </Modal>

            <Modal
                opened={!!deleteTarget}
                onClose={() => {
                    if (deleting) return;
                    setDeleteTarget(null);
                    setConfirmName('');
                }}
                title="Permanently delete"
                centered
            >
                <Stack gap="sm">
                    <Text size="sm">
                        Permanently delete <strong>{deleteTarget ? personLabel(deleteTarget) : ''}</strong>? This cannot be undone.
                    </Text>
                    <Text size="sm">This will destroy:</Text>
                    <Text size="sm" component="ul" style={{ margin: 0, paddingLeft: 18 }}>
                        <li>DBS records</li>
                        <li>references</li>
                        <li>documents</li>
                        <li>review forms</li>
                        <li>payroll</li>
                        <li>attendance</li>
                        <li>leave records</li>
                        <li>address history</li>
                        <li>HR case notes</li>
                        <li>recruitment records</li>
                        <li>certificates and training records</li>
                    </Text>
                    <TextInput
                        label={
                            deleteTarget && personLabel(deleteTarget) === deleteTarget.email
                                ? 'Type their email address to confirm'
                                : 'Type their full name to confirm'
                        }
                        value={confirmName}
                        onChange={(e) => setConfirmName(e.currentTarget.value)}
                    />
                </Stack>
                <Group justify="flex-end" mt="lg">
                    <Button
                        variant="default"
                        onClick={() => {
                            setDeleteTarget(null);
                            setConfirmName('');
                        }}
                        disabled={deleting}
                    >
                        Cancel
                    </Button>
                    <Button
                        color="red"
                        loading={deleting}
                        disabled={!deleteTarget || confirmName.trim() !== personLabel(deleteTarget)}
                        onClick={handleDelete}
                    >
                        Delete permanently
                    </Button>
                </Group>
            </Modal>
        </Box>
    );
};
