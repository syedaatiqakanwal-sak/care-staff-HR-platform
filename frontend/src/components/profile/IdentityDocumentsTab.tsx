import {
  Paper,
  Title,
  Text,
  Stack,
  Table,
  Group,
  Button,
  ActionIcon,
  TextInput,
  SimpleGrid,
  Loader,
  Center,
  Select,
  SegmentedControl,
  Divider,
  Box,
  Modal,
  Drawer,
  Badge,
  ScrollArea,
} from '@mantine/core';
import { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { Download, Trash, Shield, FileText, ClipboardCheck, FolderOpen, Eye, History, Plus } from 'lucide-react';
import { notifications } from '@mantine/notifications';
import axios from 'axios';
import { useStaffDocuments } from '../../hooks/useStaffDocuments';
import { DocumentUploadForm } from '../documents/DocumentUploadForm';
import { DocumentViewButton } from '../documents/DocumentViewButton';
import { ExpiryBadge } from '../documents/ExpiryBadge';
import { isManagementRole, canMutate } from '../../utils/roles';
import { formatDate } from '../../utils/formatDate';
import { documentTypeLabel, type StaffDocumentDto } from '../../types/documents';
import { AppConfirmModal } from '../AppConfirmModal';
import { UkDateInput } from '../UkDateInput';

/** Normalise API date values for HTML date inputs (YYYY-MM-DD). */
function toDateInputValue(value: unknown): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
  }
  return '';
}

type RtwHistoryItem = {
  id: string;
  source: string;
  isUkNational: boolean | null;
  isEeaNational: boolean | null;
  visaType: string | null;
  visaOrBrpNumber: string | null;
  shareCode: string | null;
  visaExpiryDate: string | null;
  shareCodeGeneratedDate: string | null;
  rightToWorkCheckCompleted: boolean;
  rightToWorkCheckDate: string | null;
  rightToWorkCheckExpiryDate: string | null;
  shareCodeDocumentId: string | null;
  rightToWorkDocumentId: string | null;
  shareCodeDocumentName: string | null;
  rightToWorkDocumentName: string | null;
  archivedAt: string;
};

const NATIONALITY_OPTIONS = ['British', 'Irish', 'Indian', 'Pakistani', 'Nepalese', 'Somali', 'Other'];

const INITIAL_DOC_TYPES = new Set(['PASSPORT', 'RIGHT_TO_WORK', 'SHARE_CODE']);

const YES_NO = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
];

interface IdentityDocumentsTabProps {
  profile: {
    user?: { id: string };
    id?: string;
    passportNumber?: string | null;
    passportIssuingAuthority?: string | null;
    passportExpiry?: string | Date | null;
    passportIssueDate?: string | Date | null;
    currentNationality?: string | null;
    isUkNational?: boolean | null;
    isEeaNational?: boolean | null;
    visaType?: string | null;
    visaOrBrpNumber?: string | null;
    visaExpiryDate?: string | Date | null;
    shareCode?: string | null;
    rightToWorkStatus?: string | null;
    shareCodeGeneratedDate?: string | Date | null;
    rightToWorkCheckCompleted?: boolean | null;
    rightToWorkCheckDate?: string | Date | null;
    rightToWorkCheckExpiryDate?: string | Date | null;
    furtherIsUkNational?: boolean | null;
    furtherIsEeaNational?: boolean | null;
    furtherVisaType?: string | null;
    furtherVisaOrBrpNumber?: string | null;
    furtherVisaExpiryDate?: string | Date | null;
    furtherShareCodeGeneratedDate?: string | Date | null;
    furtherRightToWorkCheckCompleted?: boolean | null;
    furtherRightToWorkCheckDate?: string | Date | null;
    furtherRightToWorkCheckExpiryDate?: string | Date | null;
  };
  isEditing?: boolean;
  onProfileChange?: (field: string, value: unknown) => void;
}

function boolToSegment(v: boolean | null | undefined): string {
  if (v === true) return 'yes';
  if (v === false) return 'no';
  return '';
}

function segmentToBool(v: string): boolean | null {
  if (v === 'yes') return true;
  if (v === 'no') return false;
  return null;
}

export function IdentityDocumentsTab({
  profile,
  isEditing = false,
  onProfileChange,
}: IdentityDocumentsTabProps) {
  const targetUserId = profile.user?.id || profile.id;
  const { documents, loading, refetch } = useStaffDocuments(targetUserId);
  const canUpload = isManagementRole() && canMutate();
  const editable = isEditing;

  const [rtwDocumentName, setRtwDocumentName] = useState<string | null>(null);
  const [shareCodeDocumentName, setShareCodeDocumentName] = useState<string | null>(null);
  const [furtherRtwDocumentName, setFurtherRtwDocumentName] = useState<string | null>(null);
  const [furtherShareCodeDocumentName, setFurtherShareCodeDocumentName] = useState<string | null>(null);
  const [rtwUploading, setRtwUploading] = useState(false);
  const [shareCodeUploading, setShareCodeUploading] = useState(false);
  const [furtherRtwUploading, setFurtherRtwUploading] = useState(false);
  const [furtherShareCodeUploading, setFurtherShareCodeUploading] = useState(false);
  const rtwFileInputRef = useRef<HTMLInputElement>(null);
  const shareCodeFileInputRef = useRef<HTMLInputElement>(null);
  const furtherRtwFileInputRef = useRef<HTMLInputElement>(null);
  const furtherShareCodeFileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ url: string; name: string; kind: 'pdf' | 'image' } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<RtwHistoryItem[]>([]);
  const [archivedDocumentIds, setArchivedDocumentIds] = useState<Set<string>>(new Set());
  const [addingRtw, setAddingRtw] = useState(false);
  const [confirmAddRtw, setConfirmAddRtw] = useState(false);

  const FILE_ACCEPT =
    '.pdf,.jpg,.jpeg,.png,.gif,.webp,.bmp,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.rtf,.odt,.ods,.odp';

  const loadRtwHistory = useCallback(async () => {
    if (!targetUserId) return;
    const token = localStorage.getItem('token');
    setHistoryLoading(true);
    try {
      const res = await axios.get(`/api/v1/staff/${targetUserId}/rtw-history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setHistoryItems(res.data?.items ?? []);
      setArchivedDocumentIds(new Set(res.data?.archivedDocumentIds ?? []));
    } catch {
      setHistoryItems([]);
      setArchivedDocumentIds(new Set());
    } finally {
      setHistoryLoading(false);
    }
  }, [targetUserId]);

  useEffect(() => {
    void loadRtwHistory();
  }, [loadRtwHistory]);

  const currentShareCodeDoc = useMemo(
    () =>
      documents.find(
        (d) => d.documentType === 'SHARE_CODE' && !archivedDocumentIds.has(d.id),
      ) ?? null,
    [documents, archivedDocumentIds],
  );
  const currentRtwDoc = useMemo(
    () =>
      documents.find(
        (d) => d.documentType === 'RIGHT_TO_WORK' && !archivedDocumentIds.has(d.id),
      ) ?? null,
    [documents, archivedDocumentIds],
  );

  useEffect(() => {
    setRtwDocumentName(currentRtwDoc?.fileName ?? null);
    setShareCodeDocumentName(currentShareCodeDoc?.fileName ?? null);
    const furtherRtwDoc = documents.find((d) => d.documentType === 'FURTHER_RIGHT_TO_WORK');
    const furtherShareCodeDoc = documents.find((d) => d.documentType === 'FURTHER_SHARE_CODE');
    setFurtherRtwDocumentName(furtherRtwDoc?.fileName ?? null);
    setFurtherShareCodeDocumentName(furtherShareCodeDoc?.fileName ?? null);
  }, [currentRtwDoc, currentShareCodeDoc, documents]);

  const applyClearedCurrent = (current: Record<string, unknown>) => {
    const keys = [
      'visaType',
      'visaOrBrpNumber',
      'shareCode',
      'rightToWorkStatus',
      'visaExpiryDate',
      'shareCodeGeneratedDate',
      'rightToWorkCheckCompleted',
      'rightToWorkCheckDate',
      'rightToWorkCheckExpiryDate',
    ] as const;
    for (const key of keys) {
      if (key in current) onProfileChange?.(key, current[key]);
    }
  };

  const hasArchivableCurrentRtw = useMemo(() => {
    return (
      !!profile.visaType ||
      !!profile.visaOrBrpNumber ||
      !!profile.shareCode ||
      !!profile.visaExpiryDate ||
      !!profile.shareCodeGeneratedDate ||
      profile.rightToWorkCheckCompleted === true ||
      !!profile.rightToWorkCheckDate ||
      !!profile.rightToWorkCheckExpiryDate ||
      !!currentShareCodeDoc ||
      !!currentRtwDoc
    );
  }, [profile, currentShareCodeDoc, currentRtwDoc]);

  const onClickAddRtw = () => {
    // First time / empty check: no archive warning — fill the form below and save.
    if (!hasArchivableCurrentRtw) return;
    setConfirmAddRtw(true);
  };

  const handleAddRtw = async () => {
    if (!targetUserId) return;
    setConfirmAddRtw(false);
    const token = localStorage.getItem('token');
    setAddingRtw(true);
    try {
      const res = await axios.post(
        `/api/v1/staff/${targetUserId}/rtw-history/add`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (res.data?.current) applyClearedCurrent(res.data.current);
      await loadRtwHistory();
      refetch();
      notifications.show({
        title: 'Right to work archived',
        message: 'Previous RTW moved to history. Enter the new check details and save.',
        color: 'green',
      });
    } catch (err: unknown) {
      const raw = axios.isAxiosError(err) ? err.response?.data?.message : null;
      const message = Array.isArray(raw) ? raw.join(' ') : raw || 'Could not add a new RTW';
      notifications.show({ title: 'Error', message: String(message), color: 'red' });
    } finally {
      setAddingRtw(false);
    }
  };

  const isUkNationalNo = profile.isUkNational === false;
  const showEeaQuestion = isUkNationalNo;
  const showVisaFields = isUkNationalNo && profile.isEeaNational === false;

  const closeViewer = () => {
    setViewer((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
  };

  const handleView = async (doc: StaffDocumentDto) => {
    const token = localStorage.getItem('token');
    try {
      const res = await axios.get(`/api/v1/documents/${doc.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const headerType = String(res.headers['content-type'] || '').split(';')[0];
      const name = doc.fileName.toLowerCase();
      const isImage = headerType.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/.test(name);
      const isPdf = headerType === 'application/pdf' || name.endsWith('.pdf');
      if (!isImage && !isPdf) {
        notifications.show({
          title: 'Preview unavailable',
          message: 'This file type cannot be shown here. Use download for Word or Excel files.',
          color: 'yellow',
        });
        return;
      }
      const blob = new Blob([res.data], { type: isPdf ? 'application/pdf' : headerType || 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      setViewer((current) => {
        if (current?.url) URL.revokeObjectURL(current.url);
        return { url, name: doc.fileName, kind: isImage ? 'image' : 'pdf' };
      });
    } catch {
      notifications.show({ title: 'Error', message: 'Could not open the document', color: 'red' });
    }
  };

  const handleDownload = async (doc: StaffDocumentDto) => {
    const token = localStorage.getItem('token');
    try {
      const res = await axios.get(`/api/v1/documents/${doc.id}/download`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      notifications.show({ title: 'Error', message: 'Download failed', color: 'red' });
    }
  };

  const handleDelete = (docId: string) => {
    setConfirmDeleteDocId(docId);
  };

  const confirmDeleteDocument = async () => {
    const docId = confirmDeleteDocId;
    if (!docId) return;
    setConfirmDeleteDocId(null);
    const token = localStorage.getItem('token');
    try {
      await axios.delete(`/api/v1/documents/${docId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      notifications.show({ title: 'Deleted', message: 'Document removed', color: 'blue' });
      refetch();
    } catch {
      notifications.show({ title: 'Error', message: 'Delete failed', color: 'red' });
    }
  };

  const passportDocs = documents.filter((d) => d.documentType === 'PASSPORT');
  const initialDocs = documents.filter((d) =>
    INITIAL_DOC_TYPES.has(d.documentType as string),
  );
  const furtherDocs = documents.filter(
    (d) => !INITIAL_DOC_TYPES.has(d.documentType as string),
  );

  const furtherIsUkNationalNo = profile.furtherIsUkNational === false;
  const showFurtherEeaQuestion = furtherIsUkNationalNo;
  const showFurtherVisaFields = furtherIsUkNationalNo && profile.furtherIsEeaNational === false;

  type UploadDocType =
    | 'RIGHT_TO_WORK'
    | 'SHARE_CODE'
    | 'FURTHER_RIGHT_TO_WORK'
    | 'FURTHER_SHARE_CODE';

  const uploadTypedDocument = async (
    e: React.ChangeEvent<HTMLInputElement>,
    documentType: UploadDocType,
  ) => {
    const file = e.target.files?.[0];
    const uploadMeta: Record<
      UploadDocType,
      {
        inputRef: React.RefObject<HTMLInputElement | null>;
        setUploading: (v: boolean) => void;
        setName: (v: string | null) => void;
        successLabel: string;
        expiry: string | Date | null | undefined;
        notesValue: string | null | undefined;
      }
    > = {
      RIGHT_TO_WORK: {
        inputRef: rtwFileInputRef,
        setUploading: setRtwUploading,
        setName: setRtwDocumentName,
        successLabel: 'Right to work document',
        expiry: profile.rightToWorkCheckExpiryDate,
        notesValue: profile.visaOrBrpNumber || profile.shareCode,
      },
      SHARE_CODE: {
        inputRef: shareCodeFileInputRef,
        setUploading: setShareCodeUploading,
        setName: setShareCodeDocumentName,
        successLabel: 'Share code document',
        expiry: profile.visaExpiryDate,
        notesValue: profile.visaOrBrpNumber || profile.shareCode,
      },
      FURTHER_RIGHT_TO_WORK: {
        inputRef: furtherRtwFileInputRef,
        setUploading: setFurtherRtwUploading,
        setName: setFurtherRtwDocumentName,
        successLabel: 'Further right to work document',
        expiry: profile.furtherRightToWorkCheckExpiryDate,
        notesValue: profile.furtherVisaOrBrpNumber,
      },
      FURTHER_SHARE_CODE: {
        inputRef: furtherShareCodeFileInputRef,
        setUploading: setFurtherShareCodeUploading,
        setName: setFurtherShareCodeDocumentName,
        successLabel: 'Further share code document',
        expiry: profile.furtherVisaExpiryDate,
        notesValue: profile.furtherVisaOrBrpNumber,
      },
    };
    const { inputRef, setUploading, setName, successLabel, expiry, notesValue } =
      uploadMeta[documentType];

    if (!file || !targetUserId) return;

    const maxBytes = 50 * 1024 * 1024;
    if (file.size > maxBytes) {
      notifications.show({
        title: 'File too large',
        message: `Your file "${file.name}" is too big (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please compress its size and reupload it. Maximum allowed size is 50 MB.`,
        color: 'red',
        autoClose: 8000,
      });
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (expiry) {
      formData.append('expiryDate', String(expiry).slice(0, 10));
    }
    if (notesValue) {
      formData.append('notes', `Visa/BRP/Share: ${notesValue}`.trim());
    }

    try {
      const token = localStorage.getItem('token');
      await axios.post(`/api/v1/staff/${targetUserId}/documents`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
        maxBodyLength: maxBytes,
        maxContentLength: maxBytes,
      });
      setName(file.name);
      refetch();
      notifications.show({
        title: 'Success',
        message: `${successLabel} uploaded successfully`,
        color: 'green',
      });
    } catch (err: unknown) {
      let msg = 'Failed to upload document. Please try again.';
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 413) {
          msg = `Your file "${file.name}" is too big. Please compress its size and reupload it (max 50 MB).`;
        } else if (Array.isArray(err.response?.data?.message)) {
          msg = err.response.data.message.join(', ');
        } else if (err.response?.data?.message) {
          msg = String(err.response.data.message);
        }
      }
      notifications.show({
        title: 'Error',
        message: msg,
        color: 'red',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRtwDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
    uploadTypedDocument(e, 'RIGHT_TO_WORK');
  const handleShareCodeDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
    uploadTypedDocument(e, 'SHARE_CODE');
  const handleFurtherRtwDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
    uploadTypedDocument(e, 'FURTHER_RIGHT_TO_WORK');
  const handleFurtherShareCodeDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
    uploadTypedDocument(e, 'FURTHER_SHARE_CODE');

  return (
    <>
    <Stack gap="xl">
      <Box>
        <Group mb="md" gap="sm" align="flex-start">
          <ClipboardCheck size={22} color="#139639" />
          <Stack gap={2}>
            <Title order={4} size={18} fw={800}>
              Initial document check
            </Title>
            <Text size="sm" c="dimmed">
              Passport, nationality, share code, and right to work documents.
            </Text>
          </Stack>
        </Group>
        <Stack gap="xl">
      <Paper p="lg" radius="md" withBorder>
        <Group mb="md" gap="sm">
          <FileText size={20} color="#267FBA" />
          <Title order={5}>Passport details</Title>
        </Group>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <TextInput
            label="Passport number"
            value={profile.passportNumber ?? ''}
            readOnly={!editable}
            onChange={(e) => onProfileChange?.('passportNumber', e.currentTarget.value || null)}
          />
          <TextInput
            label="Issuing authority"
            placeholder="Enter issuing authority"
            value={profile.passportIssuingAuthority ?? ''}
            readOnly={!editable}
            onChange={(e) =>
              onProfileChange?.('passportIssuingAuthority', e.currentTarget.value || null)
            }
          />
          <UkDateInput
            label="Issue date"
            value={toDateInputValue(profile.passportIssueDate)}
            readOnly={!editable}
            onChange={(e) =>
              onProfileChange?.('passportIssueDate', e.currentTarget.value || null)
            }
          />
          <UkDateInput
            label="Expiry date"
            value={toDateInputValue(profile.passportExpiry)}
            readOnly={!editable}
            onChange={(e) =>
              onProfileChange?.('passportExpiry', e.currentTarget.value || null)
            }
          />
        </SimpleGrid>
        {canUpload && (
          <Stack gap="sm" mt="md">
            <Text size="sm" fw={600}>
              Upload passport
            </Text>
            <DocumentUploadForm
              targetUserId={targetUserId!}
              onUploaded={refetch}
              fixedType="PASSPORT"
              linkedPassportNumber={profile.passportNumber ?? undefined}
              linkedIssueDate={toDateInputValue(profile.passportIssueDate) || undefined}
              linkedExpiryDate={toDateInputValue(profile.passportExpiry) || undefined}
              hideDates
            />
            <Text size="xs" c="dimmed">
              Linked to passport number{profile.passportNumber ? ` (${profile.passportNumber})` : ''}.
              Issue and expiry dates are saved with Edit Personal Info above — they do not depend on the file upload.
            </Text>
          </Stack>
        )}
        {passportDocs.length > 0 && (
          <Stack gap="xs" mt="md">
            <Text size="sm" c="dimmed">
              Uploaded passport files
            </Text>
            {passportDocs.map((doc) => (
              <Group key={doc.id} justify="space-between" align="flex-start">
                <Stack gap={2}>
                  <Text size="sm">{doc.fileName}</Text>
                  <Text size="xs" c="dimmed">
                    {[
                      profile.passportNumber ? `No: ${profile.passportNumber}` : null,
                      profile.passportIssueDate
                        ? `Issued: ${formatDate(profile.passportIssueDate)}`
                        : doc.issueDate
                          ? `Issued: ${formatDate(doc.issueDate)}`
                          : null,
                      profile.passportExpiry
                        ? `Expires: ${formatDate(profile.passportExpiry)}`
                        : doc.expiryDate
                          ? `Expires: ${formatDate(doc.expiryDate)}`
                          : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </Stack>
                <Group gap="xs">
                  <ActionIcon variant="light" color="brandBlue" aria-label="View document" onClick={() => handleView(doc)}>
                    <Eye size={16} />
                  </ActionIcon>
                  <ActionIcon variant="light" aria-label="Download document" onClick={() => handleDownload(doc)}>
                    <Download size={16} />
                  </ActionIcon>
                  {canUpload && (
                    <ActionIcon variant="light" color="red" onClick={() => handleDelete(doc.id)}>
                      <Trash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Group>
            ))}
          </Stack>
        )}
      </Paper>

      <Paper p="lg" radius="md" withBorder>
        <Select
          label="Nationality"
          data={NATIONALITY_OPTIONS}
          value={
            profile.currentNationality &&
            NATIONALITY_OPTIONS.includes(profile.currentNationality)
              ? profile.currentNationality
              : 'British'
          }
          onChange={(v) => v && onProfileChange?.('currentNationality', v)}
          readOnly={!editable}
          variant={editable ? 'default' : 'filled'}
        />
      </Paper>

      <Paper p="lg" radius="md" withBorder>
        <Group mb="md" gap="sm" align="flex-start">
          <Shield size={20} color="#267FBA" />
          <Stack gap={0}>
            <Title order={5}>Right to work (RTW)</Title>
            <Text size="xs" c="dimmed">
              Visa, BRP, and right to work verification
            </Text>
          </Stack>
        </Group>
        <Stack gap="md">
          <BoxField
            label="UK national?"
            value={boolToSegment(profile.isUkNational)}
            editable={editable}
            onChange={(v) => onProfileChange?.('isUkNational', segmentToBool(v))}
          />

          {showEeaQuestion && (
            <BoxField
              label="European Community (EC) / EEA national?"
              value={boolToSegment(profile.isEeaNational)}
              editable={editable}
              onChange={(v) => onProfileChange?.('isEeaNational', segmentToBool(v))}
            />
          )}

          {showVisaFields && (
            <>
              <Divider />
              <Group gap="sm">
                <Shield size={18} color="#267FBA" />
                <Text fw={700} size="sm">
                  Immigration status
                </Text>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput
                  label="Type of visa"
                  value={profile.visaType ?? ''}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.('visaType', e.currentTarget.value || null)
                  }
                />
                <TextInput
                  label="Visa number / BRP card number or share code"
                  value={profile.visaOrBrpNumber ?? ''}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.('visaOrBrpNumber', e.currentTarget.value || null)
                  }
                />
                <UkDateInput
                  label="Share code expiry date"
                  value={
                    profile.visaExpiryDate
                      ? String(profile.visaExpiryDate).slice(0, 10)
                      : ''
                  }
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.(
                      'visaExpiryDate',
                      e.currentTarget.value || null,
                    )
                  }
                />
                <UkDateInput
                  label="Share code generated date"
                  value={
                    profile.shareCodeGeneratedDate
                      ? String(profile.shareCodeGeneratedDate).slice(0, 10)
                      : ''
                  }
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.(
                      'shareCodeGeneratedDate',
                      e.currentTarget.value || null,
                    )
                  }
                />
              </SimpleGrid>

              <BoxField
                label="Right to work check completed?"
                value={boolToSegment(profile.rightToWorkCheckCompleted)}
                editable={editable}
                onChange={(v) => {
                  const next = segmentToBool(v);
                  onProfileChange?.('rightToWorkCheckCompleted', next === true);
                  if (next !== true) {
                    onProfileChange?.('rightToWorkCheckDate', null);
                    onProfileChange?.('rightToWorkCheckExpiryDate', null);
                  }
                }}
              />

              {profile.rightToWorkCheckCompleted && (
                <SimpleGrid cols={{ base: 1, sm: 2 }}>
                  <UkDateInput
                    label="Right to work check date"
                    value={
                      profile.rightToWorkCheckDate
                        ? String(profile.rightToWorkCheckDate).slice(0, 10)
                        : ''
                    }
                    readOnly={!editable}
                    onChange={(e) =>
                      onProfileChange?.(
                        'rightToWorkCheckDate',
                        e.currentTarget.value || null,
                      )
                    }
                  />
                  <UkDateInput
                    label="Right to work expiry date"
                    value={
                      profile.rightToWorkCheckExpiryDate
                        ? String(profile.rightToWorkCheckExpiryDate).slice(0, 10)
                        : ''
                    }
                    readOnly={!editable}
                    onChange={(e) =>
                      onProfileChange?.(
                        'rightToWorkCheckExpiryDate',
                        e.currentTarget.value || null,
                      )
                    }
                  />
                </SimpleGrid>
              )}
            </>
          )}

          <Box mt={16}>
              <Text fw={600} size="sm" mb={8}>
                Share code document
              </Text>
              {shareCodeDocumentName && currentShareCodeDoc ? (
                <Group gap={8}>
                  <Text size="sm" c="dimmed">
                    {shareCodeDocumentName}
                  </Text>
                  <DocumentViewButton
                    documentId={currentShareCodeDoc.id}
                    fileName={shareCodeDocumentName}
                    variant="button"
                  />
                  {canUpload && (
                    <Button
                      variant="light"
                      size="xs"
                      color="blue"
                      onClick={() => shareCodeFileInputRef.current?.click()}
                      loading={shareCodeUploading}
                    >
                      Replace document
                    </Button>
                  )}
                </Group>
              ) : (
                <Group gap={8}>
                  <Text size="sm" c="dimmed">
                    No document uploaded
                  </Text>
                  {canUpload && (
                    <Button
                      variant="light"
                      size="xs"
                      color="green"
                      onClick={() => shareCodeFileInputRef.current?.click()}
                      loading={shareCodeUploading}
                    >
                      Upload document
                    </Button>
                  )}
                </Group>
              )}
              <input
                type="file"
                ref={shareCodeFileInputRef}
                style={{ display: 'none' }}
                accept={FILE_ACCEPT}
                onChange={handleShareCodeDocumentUpload}
              />
          </Box>

          <Box mt={16}>
              <Text fw={600} size="sm" mb={8}>
                Right to work document
              </Text>
              {rtwDocumentName && currentRtwDoc ? (
                <Group gap={8}>
                  <Text size="sm" c="dimmed">
                    {rtwDocumentName}
                  </Text>
                  <DocumentViewButton
                    documentId={currentRtwDoc.id}
                    fileName={rtwDocumentName}
                    variant="button"
                  />
                  {canUpload && (
                    <Button
                      variant="light"
                      size="xs"
                      color="blue"
                      onClick={() => rtwFileInputRef.current?.click()}
                      loading={rtwUploading}
                    >
                      Replace document
                    </Button>
                  )}
                </Group>
              ) : (
                <Group gap={8}>
                  <Text size="sm" c="dimmed">
                    No document uploaded
                  </Text>
                  {canUpload && (
                    <Button
                      variant="light"
                      size="xs"
                      color="green"
                      onClick={() => rtwFileInputRef.current?.click()}
                      loading={rtwUploading}
                    >
                      Upload document
                    </Button>
                  )}
                </Group>
              )}
              <input
                type="file"
                ref={rtwFileInputRef}
                style={{ display: 'none' }}
                accept={FILE_ACCEPT}
                onChange={handleRtwDocumentUpload}
              />
          </Box>
        </Stack>
        <Text size="xs" c="dimmed" mt="sm">
          Save via &quot;Edit Personal Info&quot; on the Personal tab header.
        </Text>
      </Paper>

      <Paper p="lg" radius="md" withBorder>
        <Title order={5} mb="md">
          Stored documents
        </Title>
        <DocumentsTable
          documents={initialDocs}
          loading={loading}
          canUpload={canUpload}
          emptyLabel="No initial documents uploaded yet."
          onDownload={handleDownload}
          onView={handleView}
          onDelete={handleDelete}
        />
      </Paper>
        </Stack>
      </Box>

      <Box>
        <Group mb="md" gap="sm" align="flex-start">
          <FolderOpen size={22} color="#267FBA" />
          <Stack gap={2}>
            <Title order={4} size={18} fw={800}>
              Further document check
            </Title>
            <Text size="sm" c="dimmed">
              Separate visa, share code, and right to work details — not a copy of the initial check.
            </Text>
          </Stack>
        </Group>
        <Stack gap="xl">
      <Paper p="lg" radius="md" withBorder>
        <Group mb="md" gap="sm" align="flex-start">
          <Shield size={20} color="#267FBA" />
          <Stack gap={0}>
            <Title order={5}>Further right to work (RTW)</Title>
            <Text size="xs" c="dimmed">
              Stored independently from the initial RTW fields
            </Text>
          </Stack>
        </Group>
        <Stack gap="md">
          <BoxField
            label="UK national?"
            value={boolToSegment(profile.furtherIsUkNational)}
            editable={editable}
            onChange={(v) => onProfileChange?.('furtherIsUkNational', segmentToBool(v))}
          />

          {showFurtherEeaQuestion && (
            <BoxField
              label="European Community (EC) / EEA national?"
              value={boolToSegment(profile.furtherIsEeaNational)}
              editable={editable}
              onChange={(v) => onProfileChange?.('furtherIsEeaNational', segmentToBool(v))}
            />
          )}

          {showFurtherVisaFields && (
            <>
              <Divider />
              <Group gap="sm">
                <Shield size={18} color="#267FBA" />
                <Text fw={700} size="sm">
                  Immigration status
                </Text>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput
                  label="Type of visa"
                  value={profile.furtherVisaType ?? ''}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.('furtherVisaType', e.currentTarget.value || null)
                  }
                />
                <TextInput
                  label="Visa number / BRP card number or share code"
                  value={profile.furtherVisaOrBrpNumber ?? ''}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.('furtherVisaOrBrpNumber', e.currentTarget.value || null)
                  }
                />
                <UkDateInput
                  label="Share code expiry date"
                  value={toDateInputValue(profile.furtherVisaExpiryDate)}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.('furtherVisaExpiryDate', e.currentTarget.value || null)
                  }
                />
                <UkDateInput
                  label="Share code generated date"
                  value={toDateInputValue(profile.furtherShareCodeGeneratedDate)}
                  readOnly={!editable}
                  onChange={(e) =>
                    onProfileChange?.(
                      'furtherShareCodeGeneratedDate',
                      e.currentTarget.value || null,
                    )
                  }
                />
              </SimpleGrid>

              <BoxField
                label="Right to work check completed?"
                value={boolToSegment(profile.furtherRightToWorkCheckCompleted)}
                editable={editable}
                onChange={(v) => {
                  const next = segmentToBool(v);
                  onProfileChange?.('furtherRightToWorkCheckCompleted', next === true);
                  if (next !== true) {
                    onProfileChange?.('furtherRightToWorkCheckDate', null);
                    onProfileChange?.('furtherRightToWorkCheckExpiryDate', null);
                  }
                }}
              />

              {profile.furtherRightToWorkCheckCompleted && (
                <SimpleGrid cols={{ base: 1, sm: 2 }}>
                  <UkDateInput
                    label="Right to work check date"
                    value={toDateInputValue(profile.furtherRightToWorkCheckDate)}
                    readOnly={!editable}
                    onChange={(e) =>
                      onProfileChange?.(
                        'furtherRightToWorkCheckDate',
                        e.currentTarget.value || null,
                      )
                    }
                  />
                  <UkDateInput
                    label="Right to work expiry date"
                    value={toDateInputValue(profile.furtherRightToWorkCheckExpiryDate)}
                    readOnly={!editable}
                    onChange={(e) =>
                      onProfileChange?.(
                        'furtherRightToWorkCheckExpiryDate',
                        e.currentTarget.value || null,
                      )
                    }
                  />
                </SimpleGrid>
              )}
            </>
          )}

          {canUpload && (
            <>
              <Box mt={16}>
                <Text fw={600} size="sm" mb={8}>
                  Share code document
                </Text>
                {furtherShareCodeDocumentName ? (
                  <Group gap={8}>
                    <Text size="sm" c="dimmed">
                      {furtherShareCodeDocumentName}
                    </Text>
                    {documents.find((d) => d.documentType === 'FURTHER_SHARE_CODE') && (
                      <DocumentViewButton
                        documentId={documents.find((d) => d.documentType === 'FURTHER_SHARE_CODE')!.id}
                        fileName={furtherShareCodeDocumentName}
                        variant="button"
                      />
                    )}
                    <Button
                      variant="light"
                      size="xs"
                      color="blue"
                      onClick={() => furtherShareCodeFileInputRef.current?.click()}
                      loading={furtherShareCodeUploading}
                    >
                      Replace document
                    </Button>
                  </Group>
                ) : (
                  <Group gap={8}>
                    <Text size="sm" c="dimmed">
                      No document uploaded
                    </Text>
                    <Button
                      variant="light"
                      size="xs"
                      color="green"
                      onClick={() => furtherShareCodeFileInputRef.current?.click()}
                      loading={furtherShareCodeUploading}
                    >
                      Upload document
                    </Button>
                  </Group>
                )}
                <input
                  type="file"
                  ref={furtherShareCodeFileInputRef}
                  style={{ display: 'none' }}
                  accept={FILE_ACCEPT}
                  onChange={handleFurtherShareCodeDocumentUpload}
                />
              </Box>

              <Box mt={16}>
                <Text fw={600} size="sm" mb={8}>
                  Right to work document
                </Text>
                {furtherRtwDocumentName ? (
                  <Group gap={8}>
                    <Text size="sm" c="dimmed">
                      {furtherRtwDocumentName}
                    </Text>
                    {documents.find((d) => d.documentType === 'FURTHER_RIGHT_TO_WORK') && (
                      <DocumentViewButton
                        documentId={
                          documents.find((d) => d.documentType === 'FURTHER_RIGHT_TO_WORK')!.id
                        }
                        fileName={furtherRtwDocumentName}
                        variant="button"
                      />
                    )}
                    <Button
                      variant="light"
                      size="xs"
                      color="blue"
                      onClick={() => furtherRtwFileInputRef.current?.click()}
                      loading={furtherRtwUploading}
                    >
                      Replace document
                    </Button>
                  </Group>
                ) : (
                  <Group gap={8}>
                    <Text size="sm" c="dimmed">
                      No document uploaded
                    </Text>
                    <Button
                      variant="light"
                      size="xs"
                      color="green"
                      onClick={() => furtherRtwFileInputRef.current?.click()}
                      loading={furtherRtwUploading}
                    >
                      Upload document
                    </Button>
                  </Group>
                )}
                <input
                  type="file"
                  ref={furtherRtwFileInputRef}
                  style={{ display: 'none' }}
                  accept={FILE_ACCEPT}
                  onChange={handleFurtherRtwDocumentUpload}
                />
              </Box>
            </>
          )}
        </Stack>
        <Text size="xs" c="dimmed" mt="sm">
          Save via &quot;Edit Personal Info&quot; on the Personal tab header.
        </Text>
      </Paper>

      {canUpload && (
        <Paper p="lg" radius="md" withBorder>
          <Title order={5} mb="md">
            Upload further document
          </Title>
          <DocumentUploadForm targetUserId={targetUserId!} onUploaded={refetch} />
        </Paper>
      )}

      <Paper p="lg" radius="md" withBorder>
        <Title order={5} mb="md">
          Stored documents
        </Title>
        <DocumentsTable
          documents={furtherDocs}
          loading={loading}
          canUpload={canUpload}
          emptyLabel="No further documents uploaded yet."
          onDownload={handleDownload}
          onView={handleView}
          onDelete={handleDelete}
        />
      </Paper>
        </Stack>
      </Box>
    </Stack>

    <Modal opened={!!viewer} onClose={closeViewer} title={viewer?.name || 'Document'} size="xl" centered>
      {viewer?.kind === 'image' ? (
        <img src={viewer.url} alt={viewer.name} style={{ width: '100%', height: 'auto' }} />
      ) : viewer ? (
        <iframe title={viewer.name} src={viewer.url} style={{ width: '100%', height: '75vh', border: 'none' }} />
      ) : null}
    </Modal>

    <AppConfirmModal
      opened={!!confirmDeleteDocId}
      options={{
        title: 'Delete document',
        message: 'Delete this document?',
        confirmLabel: 'Delete',
        confirmColor: 'red',
      }}
      onCancel={() => setConfirmDeleteDocId(null)}
      onConfirm={confirmDeleteDocument}
    />

    <AppConfirmModal
      opened={confirmAddRtw}
      options={{
        title: 'Add right to work',
        message:
          'The current right to work check will be moved into History and the form will be cleared for a new check. UK/EEA nationality answers are kept. Continue?',
        confirmLabel: 'Archive and add',
        confirmColor: 'brandBlue',
      }}
      onCancel={() => setConfirmAddRtw(false)}
      onConfirm={handleAddRtw}
    />

    <Drawer
      opened={historyOpen}
      onClose={() => setHistoryOpen(false)}
      title="Right to work history"
      position="right"
      size="md"
      padding="md"
    >
      {historyLoading ? (
        <Center py="xl">
          <Loader size="sm" />
        </Center>
      ) : historyItems.length === 0 ? (
        <Text c="dimmed" size="sm">
          No previous right to work checks yet.
        </Text>
      ) : (
        <ScrollArea h="calc(100vh - 120px)" offsetScrollbars>
          <Stack gap="md">
            {historyItems.map((item) => (
              <Paper key={item.id} p="md" radius="md" withBorder>
                <Group justify="space-between" mb="xs" wrap="wrap">
                  <Text fw={700} size="sm">
                    Archived {formatDate(item.archivedAt) || ''}
                  </Text>
                  <Badge size="sm" variant="light" color="gray">
                    {item.source === 'further' ? 'Further check' : 'Previous check'}
                  </Badge>
                </Group>
                <Stack gap={6}>
                  <Text size="xs" c="dimmed">
                    UK national: {item.isUkNational == null ? '' : item.isUkNational ? 'Yes' : 'No'}
                    {' · '}
                    EEA: {item.isEeaNational == null ? '' : item.isEeaNational ? 'Yes' : 'No'}
                  </Text>
                  <Text size="sm">
                    Visa type: <Text span fw={600}>{item.visaType || ''}</Text>
                  </Text>
                  <Text size="sm">
                    Visa / BRP / share code:{' '}
                    <Text span fw={600}>
                      {item.visaOrBrpNumber || item.shareCode || ''}
                    </Text>
                  </Text>
                  <Text size="sm">
                    Share code expiry: <Text span fw={600}>{formatDate(item.visaExpiryDate) || ''}</Text>
                  </Text>
                  <Text size="sm">
                    Share code generated:{' '}
                    <Text span fw={600}>{formatDate(item.shareCodeGeneratedDate) || ''}</Text>
                  </Text>
                  <Text size="sm">
                    RTW check completed:{' '}
                    <Text span fw={600}>{item.rightToWorkCheckCompleted ? 'Yes' : 'No'}</Text>
                  </Text>
                  <Text size="sm">
                    RTW check date: <Text span fw={600}>{formatDate(item.rightToWorkCheckDate) || ''}</Text>
                  </Text>
                  <Text size="sm">
                    RTW expiry: <Text span fw={600}>{formatDate(item.rightToWorkCheckExpiryDate) || ''}</Text>
                  </Text>
                  <Group gap="xs" mt={4}>
                    {item.shareCodeDocumentId && item.shareCodeDocumentName && (
                      <DocumentViewButton
                        documentId={item.shareCodeDocumentId}
                        fileName={item.shareCodeDocumentName}
                        variant="button"
                      />
                    )}
                    {item.rightToWorkDocumentId && item.rightToWorkDocumentName && (
                      <DocumentViewButton
                        documentId={item.rightToWorkDocumentId}
                        fileName={item.rightToWorkDocumentName}
                        variant="button"
                      />
                    )}
                  </Group>
                </Stack>
              </Paper>
            ))}
          </Stack>
        </ScrollArea>
      )}
    </Drawer>
    </>
  );
}

function DocumentsTable({
  documents,
  loading,
  canUpload,
  emptyLabel,
  onDownload,
  onView,
  onDelete,
}: {
  documents: StaffDocumentDto[];
  loading: boolean;
  canUpload: boolean;
  emptyLabel: string;
  onDownload: (doc: StaffDocumentDto) => void;
  onView: (doc: StaffDocumentDto) => void;
  onDelete: (id: string) => void;
}) {
  if (loading) {
    return (
      <Center py="xl">
        <Loader size="sm" />
      </Center>
    );
  }
  if (documents.length === 0) {
    return (
      <Text c="dimmed" fs="italic">
        {emptyLabel}
      </Text>
    );
  }
  return (
    <Table.ScrollContainer minWidth={640}>
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Type</Table.Th>
            <Table.Th>File</Table.Th>
            <Table.Th>Expiry</Table.Th>
            <Table.Th>Status</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {documents.map((doc) => (
            <Table.Tr key={doc.id}>
              <Table.Td>{documentTypeLabel(doc.documentType)}</Table.Td>
              <Table.Td>{doc.fileName}</Table.Td>
              <Table.Td>{formatDate(doc.expiryDate, '')}</Table.Td>
              <Table.Td>
                <ExpiryBadge status={doc.expiryStatus} daysUntil={doc.daysUntilExpiry} />
              </Table.Td>
              <Table.Td>
                <Group gap={4}>
                  <ActionIcon variant="light" color="brandBlue" aria-label="View document" onClick={() => onView(doc)}>
                    <Eye size={16} />
                  </ActionIcon>
                  <ActionIcon variant="light" onClick={() => onDownload(doc)}>
                    <Download size={16} />
                  </ActionIcon>
                  {canUpload && (
                    <ActionIcon variant="light" color="red" onClick={() => onDelete(doc.id)}>
                      <Trash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function BoxField({
  label,
  value,
  editable,
  onChange,
}: {
  label: string;
  value: string;
  editable: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <Stack gap={6}>
      <Text size="sm" fw={600}>
        {label}
      </Text>
      <SegmentedControl
        data={YES_NO}
        value={value}
        onChange={onChange}
        disabled={!editable}
        fullWidth
      />
    </Stack>
  );
}