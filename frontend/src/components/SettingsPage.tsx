import { useState } from 'react';
import { Paper, Title, Text, Stack, Button, Box, Group, Divider, Card, ThemeIcon, PasswordInput, TextInput, VisuallyHidden } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import axios from 'axios';
import { Key, ArrowRight, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { isStrictAdmin } from '../utils/roles';
import { getSessionEmail } from '../utils/auth';

const PASSWORD_RULE = /((?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]))/;

function passwordError(value: string): string | null {
    if (value.length < 8) return 'Password must be at least 8 characters';
    if (!PASSWORD_RULE.test(value)) {
        return 'Password must contain uppercase, lowercase, number and special character';
    }
    return null;
}

export const SettingsPage = () => {
    const navigate = useNavigate();
    const isAdmin = isStrictAdmin();
    const accountEmail = getSessionEmail();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [changingPassword, setChangingPassword] = useState(false);

    const newPasswordError = newPassword.length > 0 ? passwordError(newPassword) : null;
    const confirmError = confirmPassword.length > 0 && confirmPassword !== newPassword
        ? 'Passwords do not match'
        : null;
    const canSubmit = currentPassword.length > 0
        && passwordError(newPassword) === null
        && confirmPassword === newPassword;

    const changePassword = async () => {
        if (!canSubmit) return;
        setChangingPassword(true);
        try {
            await axios.post('/api/v1/users/me/change-password', {
                currentPassword,
                newPassword,
            }, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            notifications.show({
                title: 'Password changed',
                message: 'Your password has been updated.',
                color: 'green',
            });
        } catch (err: unknown) {
            const raw = axios.isAxiosError(err) ? err.response?.data?.message : null;
            const message = Array.isArray(raw) ? raw.join(' ') : raw || 'Could not change password';
            notifications.show({ title: 'Error', message: String(message), color: 'red' });
        } finally {
            setChangingPassword(false);
        }
    };

    return (
        <Paper p={{ base: 'md', md: 'xl' }} radius="24px" shadow="xs">
            <Box mb={{ base: 'md', md: 'xl' }}>
                <Title order={4} size={28} fw={900} c="brandBlue.9">Account Settings</Title>
                <Text size="sm" c="dimmed" fw={600}>Update your password and manage organisation integrations.</Text>
            </Box>

            <Stack gap="md">
                <Card p={{ base: 'md', md: 'lg' }} radius="md" withBorder style={{ backgroundColor: '#f8f9fa' }}>
                    <Group gap="md" wrap="wrap" mb="md">
                        <ThemeIcon size={40} radius="md" color="brandBlue" variant="light">
                            <Lock size={20} />
                        </ThemeIcon>
                        <Box>
                            <Text fw={700} size="lg" c="dark">Change Password</Text>
                            <Text size="sm" c="dimmed">Update the password for your own account.</Text>
                        </Box>
                    </Group>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            void changePassword();
                        }}
                    >
                        <Stack gap="sm" maw={420}>
                            <VisuallyHidden>
                                <TextInput
                                    label="Username"
                                    type="email"
                                    name="username"
                                    autoComplete="username"
                                    value={accountEmail}
                                    readOnly
                                />
                            </VisuallyHidden>
                            <PasswordInput
                                label="Current password"
                                name="current-password"
                                autoComplete="current-password"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.currentTarget.value)}
                            />
                            <PasswordInput
                                label="New password"
                                name="new-password"
                                autoComplete="new-password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.currentTarget.value)}
                                error={newPasswordError}
                            />
                            <PasswordInput
                                label="Confirm new password"
                                name="confirm-password"
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                                error={confirmError}
                            />
                            <Group justify="flex-end">
                                <Button
                                    type="submit"
                                    color="brandBlue"
                                    loading={changingPassword}
                                    disabled={!canSubmit}
                                >
                                    Change Password
                                </Button>
                            </Group>
                        </Stack>
                    </form>
                </Card>
                {isAdmin && (
                    <>
                        <Card p={{ base: 'md', md: 'lg' }} radius="md" withBorder style={{ backgroundColor: '#f8f9fa' }}>
                            <Group justify="space-between" align="center" wrap="wrap">
                                <Group gap="md" wrap="wrap">
                                    <ThemeIcon size={40} radius="md" color="brandBlue" variant="light">
                                        <Key size={20} />
                                    </ThemeIcon>
                                    <Box>
                                        <Text fw={700} size="lg" c="dark">API Tokens</Text>
                                        <Text size="sm" c="dimmed">
                                            Create and manage secure tokens for API access and automation integrations.
                                        </Text>
                                    </Box>
                                </Group>
                                <Button
                                    rightSection={<ArrowRight size={16} />}
                                    onClick={() => navigate('/settings/api-tokens')}
                                    color="brandBlue"
                                    variant="filled"
                                    w={{ base: '100%', xs: 'auto' }}
                                >
                                    Manage Tokens
                                </Button>
                            </Group>
                        </Card>
                        <Divider />
                    </>
                )}

            </Stack>
        </Paper>
    );
};
