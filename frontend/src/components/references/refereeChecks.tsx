import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Checkbox, Group, Modal, Stack, Text, Textarea, Tooltip } from '@mantine/core';
import { AlertTriangle } from 'lucide-react';

/** Keep in step with COMPANY_EMAIL_DOMAINS in backend/src/config/company-domains.ts. */
export const COMPANY_EMAIL_DOMAINS: readonly string[] = ['letscareall.org.uk'];

export function isCompanyEmail(email: string | null | undefined): boolean {
    const value = (email || '').trim().toLowerCase();
    const at = value.lastIndexOf('@');
    if (at < 0) return false;
    const domain = value.slice(at + 1);
    return COMPANY_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

export const MIN_DELETE_REASON_LENGTH = 10;

type FlaggedReference = {
    email?: string | null;
    isSelfReference?: boolean;
    isCompanyEmail?: boolean;
    flags?: string[];
};

/** Small coloured badges for references flagged at read time by the API. */
export const ReferenceFlagBadges = ({ reference, size = 'xs' }: { reference: FlaggedReference; size?: 'xs' | 'sm' }) => {
    const self = reference.isSelfReference === true || reference.flags?.includes('Self-reference') === true;
    const company =
        reference.isCompanyEmail === true ||
        reference.flags?.includes('Company email address') === true;
    if (!self && !company) return null;
    return (
        <Group gap={4} wrap="wrap">
            {self && (
                <Tooltip
                    multiline
                    w={260}
                    withArrow
                    label="The referee email address is the same as the staff member's own email address. This reference is not independent."
                >
                    <Badge size={size} color="red" variant="filled" leftSection={<AlertTriangle size={10} />} style={{ cursor: 'help' }}>
                        Self-reference
                    </Badge>
                </Tooltip>
            )}
            {company && (
                <Tooltip
                    multiline
                    w={260}
                    withArrow
                    label="The referee uses a company email address. Check that the referee is independent of the company."
                >
                    <Badge size={size} color="orange" variant="filled" leftSection={<AlertTriangle size={10} />} style={{ cursor: 'help' }}>
                        Company email address
                    </Badge>
                </Tooltip>
            )}
        </Group>
    );
};

/** Shown under the referee email field when the address uses a company domain. */
export const CompanyEmailConfirm = ({
    email,
    checked,
    onChange,
}: {
    email: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) => {
    if (!isCompanyEmail(email)) return null;
    return (
        <Alert color="orange" variant="light" icon={<AlertTriangle size={16} />} title="Company email address">
            <Text size="sm" mb="xs">
                This referee uses a company email address. A reference should come from someone independent of the company.
            </Text>
            <Checkbox
                checked={checked}
                onChange={(e) => onChange(e.currentTarget.checked)}
                label="I confirm this referee is independent of the company"
            />
        </Alert>
    );
};

/** Modal for deleting a SUBMITTED reference: a written reason is required and is audit-logged. */
export const DeleteSubmittedReferenceModal = ({
    opened,
    description,
    loading,
    onCancel,
    onConfirm,
}: {
    opened: boolean;
    description: string;
    loading?: boolean;
    onCancel: () => void;
    onConfirm: (reason: string) => void;
}) => {
    const [reason, setReason] = useState('');
    const [touched, setTouched] = useState(false);

    useEffect(() => {
        if (opened) {
            setReason('');
            setTouched(false);
        }
    }, [opened]);

    const trimmed = reason.trim();
    const tooShort = trimmed.length < MIN_DELETE_REASON_LENGTH;

    return (
        <Modal opened={opened} onClose={() => !loading && onCancel()} title="Delete submitted reference" centered>
            <Stack>
                <Alert color="red" variant="light" icon={<AlertTriangle size={16} />} title="This cannot be undone">
                    <Text size="sm">
                        {description} A submitted reference is part of the safer recruitment record. Deleting it permanently removes the
                        referee's answers. Your name, the date and the reason below will be recorded in the audit log.
                    </Text>
                </Alert>
                <Textarea
                    label="Reason for deletion"
                    description={`Required, at least ${MIN_DELETE_REASON_LENGTH} characters.`}
                    placeholder="For example: uploaded in error, duplicate of another reference…"
                    required
                    minRows={3}
                    autosize
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.currentTarget.value)}
                    onBlur={() => setTouched(true)}
                    error={touched && tooShort ? `Please enter at least ${MIN_DELETE_REASON_LENGTH} characters.` : undefined}
                    data-autofocus
                />
                <Group justify="flex-end">
                    <Button variant="default" onClick={onCancel} disabled={loading}>
                        Cancel
                    </Button>
                    <Button
                        color="red"
                        loading={loading}
                        disabled={tooShort || loading}
                        onClick={() => {
                            setTouched(true);
                            if (!tooShort) onConfirm(trimmed);
                        }}
                    >
                        Delete
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
};
