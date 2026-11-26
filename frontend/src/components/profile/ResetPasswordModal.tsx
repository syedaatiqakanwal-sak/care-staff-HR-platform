import { useEffect, useState } from 'react';
import {
    Modal,
    Stack,
    SegmentedControl,
    PasswordInput,
    Checkbox,
    Button,
    Group,
    Text,
    Paper,
    ActionIcon,
    Tooltip,
    Alert,
} from '@mantine/core';
import axios from 'axios';
import { notifications } from '@mantine/notifications';
import { AlertTriangle, Check, Copy, Lock } from 'lucide-react';

const PASSWORD_RULE = /((?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]))/;

type ResetMode = 'auto' | 'manual';

type ResetResult = {
    password: string | null;
    emailSent: boolean;
    emailRequested: boolean;
};

type ResetPasswordModalProps = {
    opened: boolean;
    onClose: () => void;
    userId: string;
    fullName: string;
    email: string;
};

function passwordError(value: string): string | null {
    if (value.length < 8) return 'Password must be at least 8 characters';
    if (!PASSWORD_RULE.test(value)) {
        return 'Password must contain uppercase, lowercase, number and special character';
    }
    return null;
}

function errorMessage(error: unknown): string {
    if (!axios.isAxiosError(error)) return 'Failed to reset password.';
    const message = error.response?.data && typeof error.response.data === 'object'
        ? (error.response.data as { message?: unknown }).message
        : undefined;
    if (typeof message === 'string' && message.trim()) return message;
    if (Array.isArray(message)) {
        const parts = message.filter((item): item is string => typeof item === 'string');
        if (parts.length > 0) return parts.join(', ');
    }
    return 'Failed to reset password.';
}

export function ResetPasswordModal({
    opened,
    onClose,
    userId,
    fullName,
    email,
}: ResetPasswordModalProps) {
    const [mode, setMode] = useState<ResetMode>('auto');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [sendEmail, setSendEmail] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState<ResetResult | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!opened) return;
        setMode('auto');
        setPassword('');
        setConfirmPassword('');
        setSendEmail(true);
        setSubmitting(false);
        setResult(null);
        setCopied(false);
    }, [opened]);

    const manualError = mode === 'manual' ? passwordError(password) : null;
    const confirmError =
        mode === 'manual' && confirmPassword.length > 0 && confirmPassword !== password
            ? 'Passwords do not match.'
            : null;
    const manualReady =
        mode === 'auto' ||
        (manualError === null && password.length > 0 && confirmPassword === password);

    const submit = async () => {
        if (!manualReady) return;
        setSubmitting(true);
        try {
            const token = localStorage.getItem('token');
            const body: { autoGenerate: boolean; sendEmail: boolean; password?: string } = {
                autoGenerate: mode === 'auto',
                sendEmail,
            };
            if (mode === 'manual') body.password = password;

            const response = await axios.post<{
                success: boolean;
                password: string | null;
                emailSent: boolean;
            }>(`/api/v1/users/${userId}/reset-password`, body, {
                headers: { Authorization: `Bearer ${token}` },
            });

            const emailSent = response.data.emailSent === true;
            const revealed =
                mode === 'auto' && typeof response.data.password === 'string'
                    ? response.data.password
                    : null;
            const holdOpen = mode === 'auto' || (sendEmail && !emailSent);

            if (!holdOpen) {
                notifications.show({
                    title: 'Password reset',
                    message: sendEmail
                        ? 'The new password was emailed to the staff member.'
                        : 'The password was updated.',
                    color: '#139639',
                    icon: <Check size={16} />,
                });
                onClose();
                return;
            }

            setResult({
                password: revealed,
                emailSent,
                emailRequested: sendEmail,
            });
        } catch (error: unknown) {
            notifications.show({
                title: 'Reset failed',
                message: errorMessage(error),
                color: 'red',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const copyPassword = async (value: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
        } catch {
            notifications.show({
                title: 'Copy failed',
                message: 'Select the password and copy it manually.',
                color: 'red',
            });
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title="Reset password"
            centered
            size="md"
            closeOnClickOutside={!result}
            closeOnEscape={!result}
        >
            <Stack gap="md">
                <Paper p="sm" radius="md" withBorder>
                    <Text size="sm" fw={700}>{fullName}</Text>
                    <Text size="sm" c="dimmed">{email || 'No email on the profile'}</Text>
                </Paper>

                {result ? (
                    <Stack gap="sm">
                        {result.password && (
                            <Paper p="sm" radius="md" withBorder>
                                <Text size="xs" fw={700} tt="uppercase" c="dimmed" mb={6}>
                                    Temporary password
                                </Text>
                                <Group justify="space-between" wrap="nowrap" gap="xs">
                                    <Text ff="monospace" fw={700} style={{ wordBreak: 'break-all' }}>
                                        {result.password}
                                    </Text>
                                    <Tooltip label={copied ? 'Copied' : 'Copy'}>
                                        <ActionIcon
                                            variant="light"
                                            color="brandGreen"
                                            aria-label="Copy password"
                                            onClick={() => {
                                                if (result.password) void copyPassword(result.password);
                                            }}
                                        >
                                            {copied ? <Check size={16} /> : <Copy size={16} />}
                                        </ActionIcon>
                                    </Tooltip>
                                </Group>
                            </Paper>
                        )}
                        {result.emailRequested && result.emailSent && (
                            <Text size="sm">
                                A copy was emailed to {email || 'the staff member'}. Ask them to sign in and change it immediately.
                            </Text>
                        )}
                        {result.emailRequested && !result.emailSent && (
                            <Alert color="yellow" icon={<AlertTriangle size={16} />} title="Email was not sent">
                                The password was changed, but the email did not send. Share it securely with the employee yourself.
                            </Alert>
                        )}
                        {!result.emailRequested && result.password && (
                            <Text size="sm">
                                Email was not requested. Share this password securely, and ask them to change it after signing in.
                            </Text>
                        )}
                        <Button color="brandGreen" onClick={onClose}>
                            Done
                        </Button>
                    </Stack>
                ) : (
                    <Stack gap="md">
                        <SegmentedControl
                            fullWidth
                            value={mode}
                            onChange={(value) => {
                                if (value === 'auto' || value === 'manual') setMode(value);
                            }}
                            data={[
                                { label: 'Auto-generate secure password', value: 'auto' },
                                { label: 'Set password manually', value: 'manual' },
                            ]}
                        />
                        {mode === 'manual' && (
                            <>
                                <PasswordInput
                                    label="New password"
                                    description="At least 8 characters, with uppercase, lowercase, a number, and a special character"
                                    value={password}
                                    onChange={(event) => setPassword(event.currentTarget.value)}
                                    error={password.length > 0 ? manualError : null}
                                />
                                <PasswordInput
                                    label="Confirm password"
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.currentTarget.value)}
                                    error={confirmError}
                                />
                            </>
                        )}
                        <Checkbox
                            label="Email the new password to the staff member"
                            checked={sendEmail}
                            onChange={(event) => setSendEmail(event.currentTarget.checked)}
                            color="green"
                        />
                        <Group justify="flex-end">
                            <Button variant="default" onClick={onClose} disabled={submitting}>
                                Cancel
                            </Button>
                            <Button
                                color="red"
                                leftSection={<Lock size={16} />}
                                loading={submitting}
                                disabled={!manualReady}
                                onClick={submit}
                            >
                                Reset password
                            </Button>
                        </Group>
                    </Stack>
                )}
            </Stack>
        </Modal>
    );
}
