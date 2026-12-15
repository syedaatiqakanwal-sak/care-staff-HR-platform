import { Group, ActionIcon, Indicator, Avatar, Box, Text, Divider, TextInput, Menu, UnstyledButton, ScrollArea } from '@mantine/core';
import { Bell, Search, Settings, User, LogOut, ShieldCheck, Mail } from 'lucide-react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

import { useState, useEffect, useRef, type MouseEvent } from 'react';
import { notifications as notify } from '@mantine/notifications';
import api from '../utils/api';

export const TopHeader = ({ searchQuery, onSearch }: { searchQuery?: string, onSearch?: (val: string) => void }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    // null until the first successful fetch has seeded the ids already on screen.
    const seenIdsRef = useRef<Set<string> | null>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const openNotification = (metadata?: any) => {
        if (metadata?.certificateId) {
            navigate('/dashboard');
        } else if (metadata?.userId && (metadata?.kind === 'address_history_gap' || metadata?.kind === 'dbs_declaration_due')) {
            navigate(`/dashboard/staff/${metadata.userId}`);
        } else if (metadata?.userId && metadata?.kind === 'reference_submitted') {
            navigate(`/dashboard/staff/${metadata.userId}`);
        } else if (metadata?.kind === 'schedule_due' || metadata?.kind === 'schedule_created') {
            navigate('/dashboard/schedules');
        }
    };

    const fetchNotifications = async () => {
        try {
            const token = localStorage.getItem('token');
            if (!token) return;
            const res = await api.get('/api/v1/notifications');
            const fetched = Array.isArray(res.data) ? res.data : [];
            setNotifications(fetched);
            setUnreadCount(fetched.filter((n: any) => !n.isRead).length);

            const ids = fetched.map((n: any) => String(n.id));
            if (seenIdsRef.current === null) {
                seenIdsRef.current = new Set(ids);
                return;
            }
            const seen = seenIdsRef.current;
            const fresh = fetched.filter((n: any) => n?.id != null && !seen.has(String(n.id)));
            for (const id of ids) seen.add(id);
            if (fresh.length === 0) return;
            if (fresh.length > 3) {
                notify.show({
                    title: 'New notifications',
                    message: `${fresh.length} new notifications`,
                    color: '#267FBA',
                    autoClose: 8000,
                });
                return;
            }
            for (const item of fresh) {
                notify.show({
                    title: item.title,
                    message: item.message ?? '',
                    color: '#267FBA',
                    autoClose: 8000,
                    onClick: (event: MouseEvent<HTMLDivElement>) => {
                        if ((event.target as HTMLElement).closest('button')) return;
                        openNotification(item.metadata);
                    },
                });
            }
        } catch (error) {
            console.error('Failed to fetch notifications');
        }
    };

    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(fetchNotifications, 60000);
        return () => clearInterval(interval);
    }, []);

    const handleMarkRead = async (id: string, metadata?: any) => {
        try {
            await api.patch(`/api/v1/notifications/${id}/read`, {});
            // Update local state
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
            openNotification(metadata);
        } catch (error) {
            console.error('Failed to mark read');
        }
    };

    return (
        <Group
            justify="space-between"
            align="center"
            px={{ base: 'sm', md: 'xl' }}
            h="100%"
            wrap="nowrap"
            style={{ background: 'transparent', width: '100%', gap: 12, minWidth: 0 }}
        >
            <Link
                to="/dashboard"
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    textDecoration: 'none',
                    color: 'inherit',
                    gap: '10px',
                    flexShrink: 0,
                    minWidth: 0,
                    maxWidth: 'min(280px, 32%)',
                }}
            >
                <Box
                    style={{
                        backgroundColor: 'white',
                        padding: '5px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 6px 12px rgba(0,0,0,0.1)',
                        flexShrink: 0,
                    }}
                >
                    <img src="/assets/logo.png" alt="Lets Care All Logo" style={{ height: 36, width: 'auto' }} />
                </Box>
                <Box style={{ minWidth: 0 }} hiddenFrom="sm">
                    <Text fw={900} size="lg" c="#1A1A1A" style={{ lineHeight: 1, letterSpacing: '-0.5px' }} truncate>
                        Lets Care All
                    </Text>
                </Box>
                <Box style={{ minWidth: 0 }} visibleFrom="sm">
                    <Text fw={900} size="24px" c="#1A1A1A" style={{ lineHeight: 1, letterSpacing: '-0.5px' }} truncate>
                        Lets Care All
                    </Text>
                    <Text
                        size="11px"
                        c="#139639"
                        opacity={0.9}
                        fw={700}
                        tt="uppercase"
                        visibleFrom="lg"
                        style={{ fontSize: '10px', letterSpacing: '1.5px', marginTop: '4px' }}
                    >
                        HR & COMPLIANCE PORTAL
                    </Text>
                </Box>
            </Link>

            {/* Search Bar - Center */}
            <TextInput
                ref={searchInputRef}
                placeholder="Search staff..."
                type="search"
                name="staff-search"
                autoComplete="off"
                data-1p-ignore="true"
                data-lpignore="true"
                size="xs"
                radius="xl"
                leftSection={<Search size={14} color="white" />}
                value={searchQuery ?? ''}
                onChange={(e) => {
                    const val = e.currentTarget.value;
                    onSearch?.(val);
                    // Autofill writes the value without focusing this field. A real
                    // keystroke only arrives while the field is the active element.
                    const field = searchInputRef.current;
                    if (
                        val.trim() &&
                        location.pathname !== '/dashboard/staff' &&
                        field !== null &&
                        document.activeElement === field
                    ) {
                        navigate('/dashboard/staff');
                    }
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && (searchQuery || '').trim()) {
                        if (location.pathname !== '/dashboard/staff') {
                            navigate('/dashboard/staff');
                        }
                    }
                }}
                style={{ flex: '1 1 180px', minWidth: 0, maxWidth: 700, margin: '0 auto' }}
                styles={{
                    root: { minWidth: 0 },
                    wrapper: { minWidth: 0 },
                    input: {
                        backgroundColor: 'rgba(255, 255, 255, 0.9)',
                        border: '1px solid rgba(19, 150, 57, 0.35)',
                        color: '#333333',
                        minWidth: 0,
                        '&::placeholder': { color: 'rgba(51, 51, 51, 0.6)' }
                    }
                }}
                visibleFrom="sm"
            />

            {/* Right Side - Bell and Profile */}
            <Group gap="sm" wrap="nowrap" style={{ flexShrink: 0, marginLeft: 'auto' }}>
                <Menu shadow="md" width={320} position="bottom-end" radius="md">
                    <Menu.Target>
                        <ActionIcon variant="filled" color="rgba(255,255,255,0.1)" size="lg" radius="xl">
                            <Indicator
                                disabled={unreadCount === 0}
                                label={unreadCount > 9 ? '9+' : unreadCount}
                                color="#267FBA"
                                size={18}
                                offset={4}
                                withBorder
                            >
                                <Bell size={18} color="#1A1A1A" />
                            </Indicator>
                        </ActionIcon>
                    </Menu.Target>

                    <Menu.Dropdown p="xs">
                        <Menu.Label>Recent Notifications</Menu.Label>
                        <ScrollArea.Autosize mah="60vh" type="auto" offsetScrollbars style={{ overscrollBehavior: 'contain' }}>
                        {notifications.length === 0 ? (
                            <Text size="sm" c="dimmed" p="md" ta="center">No new notifications</Text>
                        ) : (
                            notifications.map((notif) => (
                                <Menu.Item
                                    key={notif.id}
                                    leftSection={
                                        notif.metadata?.certificateId ? <ShieldCheck size={16} color="#139639" /> : <Mail size={16} />
                                    }
                                    style={{ backgroundColor: notif.isRead ? 'transparent' : 'rgba(19, 150, 57, 0.1)' }}
                                    onClick={() => handleMarkRead(notif.id, notif.metadata)}
                                >
                                    <Text size="sm" fw={700} c={notif.isRead ? 'dimmed' : 'dark'}>{notif.title}</Text>
                                    <Text size="xs" c="dimmed" lineClamp={2}>{notif.message}</Text>
                                </Menu.Item>
                            ))
                        )}
                        </ScrollArea.Autosize>
                    </Menu.Dropdown>
                </Menu>

                <Divider orientation="vertical" h={32} my="auto" color="rgba(255,255,255,0.2)" visibleFrom="sm" />

                <Menu shadow="md" width={220} position="bottom-end" radius="md">
                    <Menu.Target>
                        <UnstyledButton>
                            <Group gap="xs" style={{ cursor: 'pointer' }}>
                                <Box visibleFrom="md" ta="right">
                                    <Text fw={800} size="13px" c="white" lh={1}>
                                        {localStorage.getItem('userName') || 'User'}
                                    </Text>
                                    <Text size="10px" c="white" opacity={0.7} fw={700} mt={2}>
                                        {['admin', 'manager', 'hr', 'supervisor'].includes((localStorage.getItem('role') || '').toLowerCase())
                                            ? `${(localStorage.getItem('role') || 'Management').charAt(0).toUpperCase() + (localStorage.getItem('role') || '').slice(1)} Portal`
                                            : 'Staff Portal'}
                                    </Text>
                                </Box>
                                <Avatar color="white" radius="xl" size="md" styles={{ placeholder: { backgroundColor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 900 } }}>
                                    {localStorage.getItem('userName')?.charAt(0) || 'U'}
                                </Avatar>
                            </Group>
                        </UnstyledButton>
                    </Menu.Target>

                    <Menu.Dropdown>
                        <Menu.Label>Account Management</Menu.Label>
                        {!['admin', 'manager', 'hr', 'supervisor'].includes((localStorage.getItem('role') || '').toLowerCase()) && (
                            <Menu.Item
                                component={Link}
                                to="/dashboard/me"
                                leftSection={<User size={14} />}
                            >
                                View Profile
                            </Menu.Item>
                        )}
                        <Menu.Item
                            component={Link}
                            to="/settings"
                            leftSection={<Settings size={14} />}
                        >
                            Settings
                        </Menu.Item>

                        <Menu.Divider />

                        <Menu.Item
                            color="red"
                            leftSection={<LogOut size={14} />}
                            onClick={() => navigate('/')}
                        >
                            Sign Out
                        </Menu.Item>
                    </Menu.Dropdown>
                </Menu>
            </Group>
        </Group>
    );
};

