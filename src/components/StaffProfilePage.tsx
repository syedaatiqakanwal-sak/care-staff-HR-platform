import {
    Box,
    Title,
    Text,
    Group,
    Button,
    Paper,
    Stack,
    Avatar,
    Tabs,
    Table,
    Badge,
    ThemeIcon,
    PasswordInput,
    Container,
    Divider,
    ActionIcon,
    Tooltip,
    SimpleGrid,
    Center,
    TextInput,
    Textarea,
    Select,
    SegmentedControl,
    Modal,
    LoadingOverlay,
    List,
    Menu,
    FileButton
} from '@mantine/core';
import {
    ArrowLeft,
    FileSpreadsheet,
    FileCheck,
    Eye,
    ShieldCheck,
    Shield,
    Calendar,
    Briefcase,
    User,
    Mail,
    Phone,
    Settings,
    Clock,
    Check,
    Edit,
    Save,
    X,
    Lock,
    AlertTriangle,
    AlertCircle,
    Trash,
    Download,
    Printer,
    RotateCcw,
    ChevronDown,
    ClipboardList,
    Users,
    FileText,
    Upload,
    Camera,
    ClipboardCheck,
    RefreshCw,
    CheckCircle,
    Banknote
} from 'lucide-react';
import { Link, useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useState, useEffect, useRef } from 'react';
import { ElectronicSignatureField, isDrawnSignature } from './SignaturePad';

/** Form modals fill the screen and scroll inside it. One scroller, the modal body. */
const fullScreenFormModalStyles = {
    header: { display: 'none' as const },
    content: {
        height: '100dvh',
        maxHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column' as const,
        overflow: 'hidden',
    },
    body: {
        flex: 1,
        minHeight: 0,
        overflowY: 'auto' as const,
        padding: 16,
        paddingBottom: 48,
    },
};
import { buildReviewFormDocumentHtml } from './reviewFormDocument';
import '../lib/inhouseDocxRenderer';
import axios from 'axios';
import { PersonalInformationTab } from './profile/PersonalInformationTab';
import { DbsTab } from './profile/DbsTab';
import { RecruitmentTab } from './profile/RecruitmentTab';
import { HrNotesTab } from './profile/HrNotesTab';
import { LeaveAttendanceTab } from './profile/LeaveAttendanceTab';
import { PayrollTab } from './profile/PayrollTab';
import { hasDashboardAccess, isManagementRole, isPayrollRole, canMutate, isStaffPortalRole, getStoredRole } from '../utils/roles';
import { formatDateTime } from '../utils/formatDate';
import { InHouseTrainingTab } from './profile/InHouseTrainingTab';
import { ResetPasswordModal } from './profile/ResetPasswordModal';
import {
    employmentStatusBadgeColor,
    employmentStatusLabel,
} from '../utils/employmentStatus';
import {
    DEFAULT_RECOMMEND_LABEL,
    getEmploymentReviewLayout,
    packThirdMonthDocumentation,
    unpackThirdMonthDocumentation,
} from '../utils/thirdMonthReview';
import { CompanyEmailConfirm, isCompanyEmail } from './references/refereeChecks';
import {
    fetchAuthorizedImageObjectUrl,
    profilePictureRequestPath,
} from '../utils/authImage';

const appraisalWrapTextareaStyles = {
    input: {
        whiteSpace: 'pre-wrap' as const,
        wordBreak: 'break-word' as const,
        resize: 'vertical' as const,
    },
};

// --- HELPER COMPONENT: Date Editor with Save/Cancel ---
const DateEditableCell = ({ date, onSave, isAdmin }: { date: string | null, onSave: (date: string | null) => Promise<void>, isAdmin: boolean }) => {
    const [value, setValue] = useState(date ? new Date(date).toISOString().split('T')[0] : '');
    const [isDirty, setIsDirty] = useState(false);
    const [loading, setLoading] = useState(false);

    // Sync state if the prop changes externally (e.g. after save or refresh)
    useEffect(() => {
        setValue(date ? new Date(date).toISOString().split('T')[0] : '');
        setIsDirty(false);
    }, [date]);

    if (!isAdmin) {
        return <Text size="sm">{date ? new Date(date).toLocaleDateString('en-GB') : '-'}</Text>;
    }

    const handleSave = async () => {
        setLoading(true);
        try {
            await onSave(value || null);
            setIsDirty(false); // Reset dirty state on success
        } catch (error) {
            // Error handling is done in parent, but we stop loading here
        } finally {
            setLoading(false);
        }
    };

    const handleCancel = () => {
        setValue(date ? new Date(date).toISOString().split('T')[0] : '');
        setIsDirty(false);
    };

    return (
        <Group gap={4} wrap="nowrap" align="center">
            <TextInput
                type="date"
                variant={isDirty ? "default" : "unstyled"}
                size="sm"
                value={value}
                onChange={(e) => {
                    setValue(e.target.value);
                    setIsDirty(true);
                }}
                styles={{
                    input: {
                        paddingLeft: isDirty ? 8 : 0,
                        height: 30,
                        minHeight: 30,
                        border: isDirty ? '1px solid #ced4da' : 'none',
                        backgroundColor: isDirty ? 'white' : 'transparent',
                        color: isDirty ? 'black' : 'inherit',
                        transition: 'all 0.2s',
                        cursor: 'pointer'
                    }
                }}
            />
            {isDirty && (
                <Group gap={4}>
                    <ActionIcon size="md" color="#267FBA" variant="filled" onClick={handleSave} loading={loading} title="Save Changes">
                        <Check size={14} />
                    </ActionIcon>
                    <ActionIcon size="md" color="red" variant="light" onClick={handleCancel} disabled={loading} title="Cancel">
                        <X size={14} />
                    </ActionIcon>
                </Group>
            )}
        </Group>
    );
};

// Certificate Card Component
const CertificateCard = ({ title, subtitle, provider, isCompleted, onView, onDownload, onComplete, onIncomplete, isAdmin, canMutateCerts }: { title: string, subtitle?: string, provider: string, isCompleted: boolean, onView?: () => void, onDownload?: () => void, onComplete?: () => void, onIncomplete?: () => void, isAdmin: boolean, canMutateCerts?: boolean }) => {
    const canEditCerts = canMutateCerts ?? isAdmin;
    const cardGradients = [
        'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
        'linear-gradient(135deg, #267FBA 0%, #267FBA 100%)',
        'linear-gradient(135deg, #267FBA 0%, #1d6a9e 100%)'
    ];
    const bg = cardGradients[Math.floor(Math.random() * cardGradients.length)];
    const shadow = 'rgba(19, 150, 57, 0.3)';

    return (
        <Paper
            p={0}
            radius="24"
            withBorder={false}
            style={{
                overflow: 'hidden',
                transition: 'all 0.2s ease',
                background: bg,
                boxShadow: `0 10px 40px ${shadow}`,
                position: 'relative'
            }}
            onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-6px)';
                e.currentTarget.style.boxShadow = `0 20px 50px ${shadow}`;
            }}
            onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = `0 10px 40px ${shadow}`;
            }}
        >
            <Box style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />
            <Box style={{ position: 'absolute', bottom: -40, left: -20, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />

            <Box p="sm" style={{ position: 'relative', zIndex: 1 }}>
                <Group justify="space-between" align="flex-start" mb="xs">
                    <ThemeIcon
                        variant="filled"
                        size={40}
                        radius="md"
                        style={{
                            background: 'rgba(0, 0, 0, 0.25)',
                            backdropFilter: 'blur(4px)',
                            border: '1px solid rgba(255, 255, 255, 0.25)',
                            boxShadow: 'inset 0 4px 12px rgba(0,0,0,0.1), 0 8px 24px rgba(0,0,0,0.15)',
                        }}
                    >
                        <FileCheck size={18} color="white" />
                    </ThemeIcon>
                    {isCompleted ? (
                        <Badge 
                            variant="gradient"
                            gradient={{ from: 'green.6', to: 'teal.6', deg: 90 }}
                            size="sm"
                            radius="md"
                            fw={700}
                            leftSection={<Check size={12} />}
                        >
                            Verified
                        </Badge>
                    ) : (
                        <Badge 
                            variant="filled"
                            color="orange"
                            size="sm"
                            radius="md"
                            fw={700}
                            leftSection={<Clock size={12} />}
                            styles={{ root: { color: '#1A1A1A', backgroundColor: '#FDBA74' } }}
                        >
                            Pending
                        </Badge>
                    )}
                </Group>

                <Text size="sm" fw={800} c="white" mb={4} lineClamp={2}>
                    {title}
                </Text>
                {subtitle && (
                    <Text size="xs" c="white" opacity={0.85} mb="xs" lineClamp={1}>
                        {subtitle}
                    </Text>
                )}
                <Text size="xs" c="white" opacity={0.85} mb="xs">
                    {provider}
                </Text>

                <Box
                    p="xs"
                    bg="rgba(0,0,0,0.22)"
                    style={{ borderTop: '1px solid rgba(255,255,255,0.2)', borderRadius: '0 0 12px 12px' }}
                >
                    <Group gap={4}>
                        {onView && (
                            <Button 
                                variant="filled"
                                size="xs"
                                fullWidth
                                style={{
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #ffffff',
                                    color: '#0f172a',
                                    fontWeight: 700,
                                    padding: '4px 8px',
                                    height: '28px',
                                    fontSize: '11px'
                                }}
                                leftSection={<Eye size={12} />} 
                                onClick={onView}
                            >
                                View
                            </Button>
                        )}
                        {onDownload && isAdmin && (
                            <Button 
                                variant="filled"
                                size="xs"
                                fullWidth
                                style={{
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #ffffff',
                                    color: '#0f172a',
                                    fontWeight: 700,
                                    padding: '4px 8px',
                                    height: '28px',
                                    fontSize: '11px'
                                }}
                                leftSection={<Download size={12} />} 
                                onClick={onDownload}
                            >
                                Download
                            </Button>
                        )}
                        {isCompleted ? (
                            onIncomplete && canEditCerts && (
                                <Button 
                                    variant="filled"
                                    size="xs"
                                    fullWidth
                                    style={{
                                        backgroundColor: '#fecaca',
                                        border: '1px solid #fecaca',
                                        color: '#7f1d1d',
                                        fontWeight: 700,
                                        padding: '4px 8px',
                                        height: '28px',
                                        fontSize: '11px'
                                    }}
                                    leftSection={<RotateCcw size={12} />} 
                                    onClick={onIncomplete}
                                >
                                    Incomplete
                                </Button>
                            )
                        ) : (
                            onComplete && canEditCerts && (
                                <Button 
                                    variant="filled"
                                    size="xs"
                                    fullWidth
                                    style={{
                                        backgroundColor: '#bfdbfe',
                                        border: '1px solid #bfdbfe',
                                        color: '#1e3a8a',
                                        fontWeight: 700,
                                        padding: '4px 8px',
                                        height: '28px',
                                        fontSize: '11px'
                                    }}
                                    leftSection={<CheckCircle size={12} />} 
                                    onClick={onComplete}
                                >
                                    Complete
                                </Button>
                            )
                        )}
                    </Group>
                </Box>
            </Box>
        </Paper>
    );
};

// Match Scheduled Forms page status from date + signatures
const getReviewScheduleStatus = (form: {
    dateOfReview?: string | null;
    formSubType?: string | null;
    careStaffSignature?: string | null;
    reviewerSignature?: string | null;
}): 'Completed' | 'Due today' | 'Overdue' | 'Upcoming' => {
    const hasSig = (value?: string | null) =>
        typeof value === 'string' && value.trim().length > 0 && value !== 'null' && value !== 'undefined';
    const staffSigned = hasSig(form.careStaffSignature);
    const isSelfReview =
        form.formSubType === 'Appraisal Form 3 Self Review' ||
        form.formSubType === 'Appraisal Form 4 Self Review';
    const completed = isSelfReview ? staffSigned : staffSigned && hasSig(form.reviewerSignature);
    if (completed) return 'Completed';

    const date = String(form.dateOfReview || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Upcoming';
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (date === todayStr) return 'Due today';
    if (date < todayStr) return 'Overdue';
    return 'Upcoming';
};

// Review Form Cards Component (similar to Course Cards)
const ReviewFormCards = ({ forms, onEdit, onDelete, onDownload, onView, onDocumentView, isAdmin, canDelete }: { forms: any[], onEdit: (form: any) => void, onDelete: (form: any) => void, onDownload: (form: any) => void, onView: (form: any) => void, onDocumentView: (form: any) => void, isAdmin: boolean, canDelete?: boolean }) => {
    const allowDelete = canDelete ?? isAdmin;
    if (forms.length === 0) {
        return <Text c="dimmed" ta="center" py="xl">No saved forms found.</Text>;
    }

    const cardGradients = [
        'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
        'linear-gradient(135deg, #267FBA 0%, #267FBA 100%)',
        'linear-gradient(135deg, #267FBA 0%, #1d6a9e 100%)',
        'linear-gradient(135deg, #6A1B9A 0%, #8E24AA 100%)'
    ];

    return (
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3, lg: 4 }} spacing="lg">
            {forms.map((form, i) => {
                const bgIdx = i % cardGradients.length;
                const bg = cardGradients[bgIdx];
                const formTypeLabel = form.formType === 'review' ? 'Review' : form.formType === 'appraisal' ? 'Appraisal' : 'Supervision';
                const scheduleStatus = getReviewScheduleStatus(form);
                const dateLabel = form.dateOfReview
                    ? new Date(form.dateOfReview).toLocaleDateString('en-GB')
                    : '';

                return (
                    <Paper key={form.id} p="md" radius="xl" withBorder={false} style={{
                        transition: 'transform 0.2s',
                        background: bg,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-5px)';
                            e.currentTarget.style.boxShadow = '0 12px 30px rgba(0,0,0,0.2)';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = '0 8px 24px rgba(0,0,0,0.15)';
                        }}>
                        <Box style={{ position: 'absolute', top: -20, right: -20, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', pointerEvents: 'none' }} />

                        <Group justify="space-between" mb="sm" wrap="nowrap" style={{ position: 'relative', zIndex: 1 }}>
                            <ThemeIcon variant="filled" color="rgba(255,255,255,0.2)" size="lg" radius="md" style={{ backdropFilter: 'blur(4px)' }}>
                                {form.formType === 'review' ? <FileText size={18} color="white" /> : form.formType === 'appraisal' ? <ClipboardList size={18} color="white" /> : <Users size={18} color="white" />}
                            </ThemeIcon>
                            <Group gap={4} onClick={(e) => e.stopPropagation()}>
                                {!isAdmin && (
                                    <>
                                        <ActionIcon variant="filled" color="white" c="#0f172a" size="sm" onClick={() => onDocumentView(form)} title="View">
                                            <Eye size={14} />
                                        </ActionIcon>
                                        {!form.careStaffSignature && (
                                            <ActionIcon variant="filled" color="green" size="sm" onClick={() => onView(form)} title="Sign Form">
                                                <Edit size={14} />
                                            </ActionIcon>
                                        )}
                                    </>
                                )}
                                {isAdmin && (
                                    <>
                                        <ActionIcon variant="filled" color="white" c="#0f172a" size="sm" onClick={() => onDocumentView(form)} title="View">
                                            <Eye size={14} />
                                        </ActionIcon>
                                        <ActionIcon variant="filled" color="white" c="#0f172a" size="sm" onClick={() => onEdit(form)} title="Edit">
                                            <Edit size={14} />
                                        </ActionIcon>
                                        <ActionIcon variant="filled" color="white" c="#0f172a" size="sm" onClick={() => onDownload(form)} title="Download">
                                            <Download size={14} />
                                        </ActionIcon>
                                    </>
                                )}
                                {allowDelete && (
                                    <ActionIcon variant="filled" color="red" size="sm" onClick={() => onDelete(form)}>
                                        <Trash size={14} />
                                    </ActionIcon>
                                )}
                            </Group>
                        </Group>
                        <Title order={5} mb={2} size={16} fw={800} c="white" lineClamp={2}>{form.formSubType} {formTypeLabel}</Title>
                        <Text size="xs" c="white" opacity={0.9} fw={600} mb={4} lineClamp={1}>{form.staffName}</Text>
                        <Badge variant="filled" size="sm" radius="sm" style={{ background: '#ffffff', color: '#0f172a' }}>
                            {dateLabel ? `${scheduleStatus} · ${dateLabel}` : scheduleStatus}
                        </Badge>
                    </Paper>
                );
            })}
        </SimpleGrid>
    );
};

export const StaffProfilePage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const [activeTab, setActiveTab] = useState<string | null>(searchParams.get('tab') === 'personal-details' ? 'personal' : (searchParams.get('tab') || 'personal'));
    const [selectedTrainingMonth, setSelectedTrainingMonth] = useState<string | null>('1');
    const [saveLoading, setSaveLoading] = useState(false);
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
    const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
    const profilePictureUrlRef = useRef<string | null>(null);

    // Dynamic Course State
    const [allCourses, setAllCourses] = useState<any[]>([]);

    // Scroll to top when component mounts
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }, [id]);

    // Sync tab from URL if it changes
    useEffect(() => {
        const tabParam = searchParams.get('tab');
        if (tabParam && tabParam !== 'vle') {
            setActiveTab(tabParam === 'personal-details' ? 'personal' : tabParam);
        }
    }, [searchParams]);

    const [certificates, setCertificates] = useState<any[]>([]);
    const [trainingRecords, setTrainingRecords] = useState<any[]>([]);
    const [certificateFilter, setCertificateFilter] = useState<'verified' | 'pending'>('verified');


    // Secure Certificate Viewer State
    const [showCertModal, setShowCertModal] = useState(false);
    const [viewingCert, setViewingCert] = useState<{ id: string, title: string, url: string } | null>(null);
    const [certLoading, setCertLoading] = useState(false);

    // --- SUB-MODULE SELECTION STATE ---
    const [subModuleModalOpen, setSubModuleModalOpen] = useState(false);
    const [monthlyReportMonth, setMonthlyReportMonth] = useState<string | null>(String(new Date().getMonth() + 1));
    const [monthlyReportYear, setMonthlyReportYear] = useState<string | null>(String(new Date().getFullYear()));
    const [yearlyReportYear, setYearlyReportYear] = useState<string | null>(String(new Date().getFullYear()));
    const [downloadingMonthlyReport, setDownloadingMonthlyReport] = useState(false);
    const [downloadingYearlyReport, setDownloadingYearlyReport] = useState(false);
    const [downloadingEnrollmentReport, setDownloadingEnrollmentReport] = useState(false);
    const [viewingReport, setViewingReport] = useState<{ type: 'monthly' | 'yearly', url: string } | null>(null);
    const [pendingEnrollment, setPendingEnrollment] = useState<{ courseName: string, date: string, subModules: string[] } | null>(null);
    const [selectedSubModule, setSelectedSubModule] = useState<string | null>(null);
    const [enrollmentLoading, setEnrollmentLoading] = useState(false);

    // --- CUSTOM CONFIRMATION MODAL STATE ---
    const [confirmModal, setConfirmModal] = useState<{
        opened: boolean;
        title: string;
        message: React.ReactNode;
        onConfirm: () => void;
        confirmLabel?: string;
        color?: string;
    }>({
        opened: false,
        title: '',
        message: '',
        onConfirm: () => { }
    });

    // --- REFERENCES MODAL STATE ---
    const [professionalRefModal, setProfessionalRefModal] = useState(false);
    const [personalRefModal, setPersonalRefModal] = useState(false);
    const [referenceFormData, setReferenceFormData] = useState({
        name: '',
        position: '',
        company: '',
        email: '',
        phone: '',
        relationship: '',
        address: '',
        notes: ''
    });
    const [referenceLoading, setReferenceLoading] = useState(false);
    const [refCompanyEmailConfirmed, setRefCompanyEmailConfirmed] = useState(false);
    const [references, setReferences] = useState<any[]>([]);

    // Review/Appraisal/Supervision Form State
    const [reviewFormModal, setReviewFormModal] = useState(false);
    const [reviewFormType, setReviewFormType] = useState<'review' | 'appraisal' | 'supervision'>('review');
    const [reviewFormSubType, setReviewFormSubType] = useState<string>('');
    const [firstYearAppraisalModal, setFirstYearAppraisalModal] = useState(false);
    const [form3Modal, setForm3Modal] = useState(false);
    const [selfReviewModal, setSelfReviewModal] = useState(false);
    const emptySelfReview = () => ({
        staffName: '',
        appraiser: 'Dalia Elsadany',
        jobTitle: '',
        date: '',
        meetResponsibilities: '',
        achieveGoals: '',
        strengths: '',
        weakness: '',
        proposedObjectives: '',
        developmentUndertaken: '',
        developmentHelped: '',
        constraints: '',
        trainingRequirements: '',
        personalProgress: '',
        motivates: '',
        demotivates: '',
        teamDynamics: '',
        signature: '',
        signatureDate: '',
    });
    const [selfReviewData, setSelfReviewData] = useState(emptySelfReview());
    const emptyForm3 = () => ({
        staffName: '',
        appraiser: 'Dalia Elsadany',
        jobTitle: '',
        date: '',
        summary: '',
        objectives: [{ objective: '', how: '', dateAchieved: '', evidence: '' }] as Array<{ objective: string; how: string; dateAchieved: string; evidence: string }>,
        employeeSignature: '',
        employeeDate: '',
        appraiserSignature: '',
        appraiserDate: '',
        rating: '',
    });
    const [form3Data, setForm3Data] = useState(emptyForm3());
    const [supervisionFormModal, setSupervisionFormModal] = useState(false);
    const [editingAppraisalFormId, setEditingAppraisalFormId] = useState<string | null>(null);
    const [isViewMode, setIsViewMode] = useState(false);
    const appraisalFormPrintRef = useRef<HTMLDivElement>(null);
    const [firstYearAppraisalData, setFirstYearAppraisalData] = useState({
        // Preparation for Appraisal Section
        appraiseeName: '',
        appraiseeJobTitle: '',
        appraisalDate: '',
        keyResponsibilities: '',
        partsDoneWell: '',
        objectives: [] as Array<{ objective: string; measure: string; score: string }>,
        capabilityScores: {} as Record<string, { score: string; notes: string }>,
        newRoleRequirements: '',
        newRoleCapabilities: {} as Record<string, { score: string; notes: string }>,
        difficulties: '',
        supportFromManager: '',
        trainingNeeded: '',
        supportNeeded: '',
        complianceResponsibilities: '',
        relationshipWithManagers: '',
        reviewerComments1: '',
        reviewerComments2: '',
        reviewerComments3: '',
        relationshipWithCoworkers: '',
        careerGoals2Years: '',
        careerGoals5Years: '',
        otherPoints: '',
        // Performance Appraisal Form Section
        appraiserName: '',
        appraiserJobTitle: '',
        lengthInPosition: '',
        appraiserDate: '',
        currentBusinessNeeds: '',
        gatheredInformation: '',
        currentPerformanceStrengths: '',
        appraiserObjectives: [] as Array<{ objective: string; measure: string; score: string; comment: string }>,
        appraiserCapabilityScores: {} as Record<string, { score: string; notes: string }>,
        appraiserNewRoleCapabilities: {} as Record<string, { score: string; notes: string }>,
        improvementDetails: '',
        developmentTraining: '',
        training1: '',
        training1How: '',
        training2: '',
        training2How: '',
        training3: '',
        training3How: '',
        jobDescriptionChanges: '',
        interviewNotes: '',
        appraiseeComments: '',
        appraiseeSignature: '',
        appraiserSignature: '',
        signatureDate: '',
        // Action Plan Section
        actionPlanName: '',
        actionPlanItems: [] as Array<{ keyArea: string; actionPlan: string; targetDate: string }>
    });
    const [reviewFormData, setReviewFormData] = useState({
        staffName: '',
        startDate: '',
        dateOfReview: '',
        documentationComments: '',
        jobPerformanceGrade: '',
        jobPerformanceReason: '',
        trainingDevelopmentGrade: '',
        trainingDevelopmentReason: '',
        communicationSkillsGrade: '',
        communicationSkillsReason: '',
        attendancePunctualityGrade: '',
        attendancePunctualityReason: '',
        reviewerCommentOverallWork: '',
        reviewerCommentProgressTraining: '',
        reviewerCommentTeamWorking: '',
        reviewerCommentAttendance: '',
        recommendedForReview: '',
        reviewReasons: '',
        careStaffSignature: '',
        careStaffDate: '',
        reviewerSignature: '',
        reviewerDate: '',
        // Supervision form fields
        superviseeName: '',
        supervisorName: '',
        supervisionDate: '',
        supervisionFrequency: '',
        agreedActionsLastReview: '',
        roleExperience: '',
        newSkillsUsed: '',
        challengesFaced: '',
        trainingImplementation: '',
        personalDevelopment: '',
        goalsBeforeNextSupervision: '',
        supervisorFeedback: '',
        otherDiscussionAreas: '',
        agreedActions: '',
        superviseeSignature: '',
        superviseeSignatureDate: '',
        supervisorSignature: '',
        supervisorSignatureDate: '',
        // 2nd Year supervision extra fields
        biggestAchievement: '',
        organisationValues: '',
        remainingChallenges: '',
        learningAndDevelopment: '',
        familiesGrade: '',
        familiesComment: '',
        timekeepingGrade: '',
        timekeepingComment: '',
        extra3Grade: '',
        extra3Comment: '',
        extra4Grade: '',
        extra4Comment: ''
    });
    const [reviewForms, setReviewForms] = useState<any[]>([]);
    const [reviewFormLoading, setReviewFormLoading] = useState(false);
    const [deleteReviewFormModal, setDeleteReviewFormModal] = useState(false);
    const [reviewDocumentHtml, setReviewDocumentHtml] = useState<string | null>(null);
    const reviewDocumentFrame = useRef<HTMLIFrameElement>(null);
    const [reviewFormToDelete, setReviewFormToDelete] = useState<any>(null);
    const [editingReviewFormId, setEditingReviewFormId] = useState<string | null>(null);

    // Helper to open confirmation
    const openConfirmation = (title: string, message: React.ReactNode, onConfirm: () => void, confirmLabel = 'Confirm', color = 'brandBlue') => {
        setConfirmModal({
            opened: true,
            title,
            message,
            onConfirm,
            confirmLabel,
            color
        });
    };

    // --- ANTI-SCREENSHOT STATE ---
    const [isSecureVisible, setIsSecureVisible] = useState(true);
    const secureVisibleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // --- ANTI-SCREENSHOT LOGIC ---
    useEffect(() => {
        const handleBlur = () => {
            // When window loses focus (e.g., clicking Snipping Tool or switching tabs), hide content
            if (showCertModal) {
                setIsSecureVisible(false);
            }
        };

        const handleFocus = () => {
            // Restore visibility when user clicks back on the page
            setIsSecureVisible(true);
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            // Detect PrintScreen key
            if (e.key === 'PrintScreen') {
                setIsSecureVisible(false);
                notifications.show({
                    title: 'Security Alert',
                    message: 'Screenshots are disabled for this document.',
                    color: 'red',
                    icon: <AlertTriangle size={16} />
                });
                // Keep it hidden for a moment to ruin the screenshot
                secureVisibleTimeoutRef.current = setTimeout(() => setIsSecureVisible(true), 2000);
            }
        };

        // Attach listeners
        window.addEventListener('blur', handleBlur);
        window.addEventListener('focus', handleFocus);
        window.addEventListener('keyup', handleKeyUp);

        // Add CSS to block printing via browser menu (Ctrl+P)
        const style = document.createElement('style');
        style.innerHTML = `
            @media print {
                body { display: none !important; }
            }
        `;
        document.head.appendChild(style);

        return () => {
            window.removeEventListener('blur', handleBlur);
            window.removeEventListener('focus', handleFocus);
            window.removeEventListener('keyup', handleKeyUp);
            document.head.removeChild(style);
            if (secureVisibleTimeoutRef.current) {
                clearTimeout(secureVisibleTimeoutRef.current);
                secureVisibleTimeoutRef.current = null;
            }
        };
    }, [showCertModal]);


    const isAdmin = hasDashboardAccess();
    const canManage = isManagementRole() && canMutate();
    const canViewHrNotes = isManagementRole();
    const canViewPayroll = isPayrollRole();
    // In-House Training Plan: Admin/HR/Manager can view; only Admin/HR can edit; Staff cannot see.
    const inHouseRole = getStoredRole();
    const canViewInHouseTraining = inHouseRole === 'admin' || inHouseRole === 'hr' || inHouseRole === 'manager';
    const canEditInHouseTraining = (inHouseRole === 'admin' || inHouseRole === 'hr') && canMutate();

    // Fetch Profile Data & Courses
    useEffect(() => {
        const controller = new AbortController();
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            try {
                const token = localStorage.getItem('token');
                if (!token) {
                    navigate('/login');
                    if (!cancelled) setLoading(false);
                    return;
                }

                // 1. Fetch Dynamic Courses List
                try {
                    const coursesRes = await axios.get('/api/v1/courses', {
                        headers: { Authorization: `Bearer ${token}` },
                        signal: controller.signal,
                    });
                    if (!cancelled) setAllCourses(coursesRes.data);
                } catch (courseErr) {
                    if (!cancelled && !axios.isCancel(courseErr)) {
                        console.error('Failed to fetch courses list', courseErr);
                    }
                }

                if (cancelled) return;

                // 2. Fetch Profile
                let endpoint = '';
                if (window.location.pathname.includes('/me') || !id) {
                    endpoint = '/api/v1/staff/me';
                } else {
                    endpoint = `/api/v1/staff/${id}`;
                }

                const response = await axios.get(endpoint, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                });
                if (cancelled) return;
                setProfile(response.data);

                // Profile picture loads in its own effect so aborting this
                // data fetch (Strict Mode remount / navigation) cannot leave
                // the avatar stuck on initials after a cancelled blob request.

                // 3. Fetch Linked Data (Certificates, Training)
                const targetUserId = response.data.user?.id || response.data.id;
                if (targetUserId && !cancelled) {
                    // Certificates
                    try {
                    const certResponse = await axios.get(`/api/v1/certificates/staff/${targetUserId}`, {
                        headers: { Authorization: `Bearer ${token}` },
                        signal: controller.signal,
                    });
                    if (!cancelled) {
                        const flatCerts = certResponse.data.flatMap((g: any) => g.certificates);
                        setCertificates(flatCerts);
                    }
                    } catch (err) {
                        if (!cancelled && !axios.isCancel(err)) {
                            console.error('Failed to fetch certificates', err);
                        }
                    }

                    // Training Records
                    try {
                        const trainingRes = await axios.get(`/api/v1/training/staff/${targetUserId}`, {
                            headers: { Authorization: `Bearer ${token}` },
                            signal: controller.signal,
                        });
                        if (!cancelled) setTrainingRecords(trainingRes.data);
                    } catch (err) {
                        if (!cancelled && !axios.isCancel(err)) {
                            console.error('Failed to fetch training records', err);
                        }
                    }

                    // Review Forms
                    try {
                        const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                            headers: { Authorization: `Bearer ${token}` },
                            signal: controller.signal,
                        });
                        if (!cancelled) setReviewForms(reviewFormsRes.data);
                    } catch (err) {
                        if (!cancelled && !axios.isCancel(err)) {
                            console.error("Failed to fetch review forms", err);
                        }
                    }

                }
            } catch (error: any) {
                if (cancelled || axios.isCancel(error)) return;
                console.error('Failed to fetch profile data', error);
                const role = localStorage.getItem('role');
                if (role === 'staff' && !window.location.pathname.includes('/me')) {
                    notifications.show({ title: 'Access Denied', message: 'You can only view your own profile.', color: 'red' });
                    navigate('/dashboard/me');
                } else {
                    notifications.show({
                        title: 'Error',
                        message: 'Could not load profile data.',
                        color: 'red'
                    });
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchData();

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [id, navigate]);

    // Load the avatar as an authorized blob. Revoke only when the source
    // changes or the page unmounts — never on an unrelated re-render.
    useEffect(() => {
        const userId = profile?.user?.id;
        const stored =
            typeof profile?.profilePicture === 'string' ? profile.profilePicture.trim() : '';

        if (!userId || !stored) {
            if (profilePictureUrlRef.current) {
                URL.revokeObjectURL(profilePictureUrlRef.current);
                profilePictureUrlRef.current = null;
            }
            setProfilePictureUrl(null);
            return;
        }

        const controller = new AbortController();
        let cancelled = false;
        const requestPath = profilePictureRequestPath(userId, stored);

        (async () => {
            try {
                const blobUrl = await fetchAuthorizedImageObjectUrl(requestPath, {
                    signal: controller.signal,
                });
                if (cancelled) {
                    if (blobUrl) URL.revokeObjectURL(blobUrl);
                    return;
                }
                if (profilePictureUrlRef.current) {
                    URL.revokeObjectURL(profilePictureUrlRef.current);
                }
                profilePictureUrlRef.current = blobUrl;
                setProfilePictureUrl(blobUrl);
            } catch (error) {
                if (cancelled || axios.isCancel(error)) return;
                console.error('Failed to load profile picture:', error);
                if (profilePictureUrlRef.current) {
                    URL.revokeObjectURL(profilePictureUrlRef.current);
                    profilePictureUrlRef.current = null;
                }
                setProfilePictureUrl(null);
            }
        })();

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [profile?.user?.id, profile?.profilePicture]);

    // Cleanup blob URL on unmount only (avoid revoking the active URL on every update)
    useEffect(() => {
        return () => {
            if (profilePictureUrlRef.current) {
                URL.revokeObjectURL(profilePictureUrlRef.current);
                profilePictureUrlRef.current = null;
            }
        };
    }, []);

    // Handler functions for review forms
    const handleReviewFormEdit = (form: any, preserveViewMode: boolean = false) => {
        // Reset view mode when editing (admin action), unless we're preserving it for view mode
        if (!preserveViewMode) {
            setIsViewMode(false);
        }
        if (form.formType === 'appraisal' && (form.formSubType === 'Appraisal Form 3 Self Review' || form.formSubType === 'Appraisal Form 4 Self Review')) {
            setReviewFormSubType(form.formSubType);
            setEditingAppraisalFormId(form.id);
            const blank = emptySelfReview();
            try {
                const parsed = form.documentationComments ? JSON.parse(form.documentationComments) : null;
                const data = parsed?.data || {};
                setSelfReviewData({ ...blank, ...data });
            } catch {
                setSelfReviewData(blank);
            }
            setSelfReviewModal(true);
            return;
        }
        if (form.formType === 'appraisal' && (form.formSubType === 'Appraisal Form 3' || form.formSubType === 'Appraisal Form 4')) {
            setReviewFormSubType(form.formSubType);
            setEditingAppraisalFormId(form.id);
            const blank = emptyForm3();
            try {
                const parsed = form.documentationComments ? JSON.parse(form.documentationComments) : null;
                const data = parsed?.data || parsed || {};
                setForm3Data({ ...blank, ...data, objectives: Array.isArray(data.objectives) && data.objectives.length ? data.objectives : blank.objectives });
            } catch {
                setForm3Data(blank);
            }
            setForm3Modal(true);
            return;
        }
        // Check if it's a 1st Year or Second Year Appraisal
        if (form.formType === 'appraisal' && (form.formSubType === '1st Year Appraisal' || form.formSubType === 'Second Year Appraisal')) {
            // Open the 1st Year Appraisal form modal
            setReviewFormSubType(form.formSubType);
            
            // Default empty state
            const defaultAppraisalData = {
                // Preparation for Appraisal Section
                appraiseeName: '',
                appraiseeJobTitle: '',
                appraisalDate: '',
                keyResponsibilities: '',
                partsDoneWell: '',
                objectives: [] as Array<{ objective: string; measure: string; score: string }>,
                capabilityScores: {} as Record<string, { score: string; notes: string }>,
                newRoleRequirements: '',
                newRoleCapabilities: {} as Record<string, { score: string; notes: string }>,
                difficulties: '',
                supportFromManager: '',
                trainingNeeded: '',
                supportNeeded: '',
                complianceResponsibilities: '',
                relationshipWithManagers: '',
                relationshipWithCoworkers: '',
                reviewerComments1: '',
                reviewerComments2: '',
                reviewerComments3: '',
                careerGoals2Years: '',
                careerGoals5Years: '',
                otherPoints: '',
                // Performance Appraisal Form Section
                appraiserName: '',
                appraiserJobTitle: '',
                lengthInPosition: '',
                appraiserDate: '',
                currentBusinessNeeds: '',
                gatheredInformation: '',
                currentPerformanceStrengths: '',
                appraiserObjectives: [] as Array<{ objective: string; measure: string; score: string; comment: string }>,
                appraiserCapabilityScores: {} as Record<string, { score: string; notes: string }>,
                appraiserNewRoleCapabilities: {} as Record<string, { score: string; notes: string }>,
                improvementDetails: '',
                developmentTraining: '',
                training1: '',
                training1How: '',
                training2: '',
                training2How: '',
                training3: '',
                training3How: '',
                jobDescriptionChanges: '',
                interviewNotes: '',
                appraiseeComments: '',
                appraiseeSignature: '',
                appraiserSignature: '',
                signatureDate: '',
                actionPlanName: '',
                actionPlanItems: [] as Array<{ keyArea: string; actionPlan: string; targetDate: string }>
            };
            
            // Try to parse the appraisal data from documentationComments (stored as JSON)
            let parsedData: any = {};
            if (form.documentationComments) {
                try {
                    const parsed = JSON.parse(form.documentationComments);
                    if (parsed.type === 'firstYearAppraisal' && parsed.data) {
                        parsedData = parsed.data;
                    }
                } catch (e) {
                    // If parsing fails, it might be regular text, so use default
                    console.error('Failed to parse appraisal data', e);
                }
            }
            
            // Deep merge parsed data with defaults, ensuring nested objects are properly initialized
            const mergedData = {
                ...defaultAppraisalData,
                ...parsedData,
                // Ensure arrays are initialized
                objectives: parsedData.objectives && Array.isArray(parsedData.objectives) && parsedData.objectives.length > 0 
                    ? parsedData.objectives 
                    : defaultAppraisalData.objectives,
                appraiserObjectives: parsedData.appraiserObjectives && Array.isArray(parsedData.appraiserObjectives) && parsedData.appraiserObjectives.length > 0 
                    ? parsedData.appraiserObjectives 
                    : defaultAppraisalData.appraiserObjectives,
                actionPlanItems: parsedData.actionPlanItems && Array.isArray(parsedData.actionPlanItems) && parsedData.actionPlanItems.length > 0 
                    ? parsedData.actionPlanItems 
                    : defaultAppraisalData.actionPlanItems,
                // Ensure nested objects are initialized
                capabilityScores: parsedData.capabilityScores && typeof parsedData.capabilityScores === 'object' && Object.keys(parsedData.capabilityScores).length > 0
                    ? parsedData.capabilityScores
                    : defaultAppraisalData.capabilityScores,
                newRoleCapabilities: parsedData.newRoleCapabilities && typeof parsedData.newRoleCapabilities === 'object' && Object.keys(parsedData.newRoleCapabilities).length > 0
                    ? parsedData.newRoleCapabilities
                    : defaultAppraisalData.newRoleCapabilities,
                appraiserCapabilityScores: parsedData.appraiserCapabilityScores && typeof parsedData.appraiserCapabilityScores === 'object' && Object.keys(parsedData.appraiserCapabilityScores).length > 0
                    ? parsedData.appraiserCapabilityScores
                    : defaultAppraisalData.appraiserCapabilityScores,
                appraiserNewRoleCapabilities: parsedData.appraiserNewRoleCapabilities && typeof parsedData.appraiserNewRoleCapabilities === 'object' && Object.keys(parsedData.appraiserNewRoleCapabilities).length > 0
                    ? parsedData.appraiserNewRoleCapabilities
                    : defaultAppraisalData.appraiserNewRoleCapabilities,
                // Override with form-level data if available
                appraiseeName: form.staffName || parsedData.appraiseeName || defaultAppraisalData.appraiseeName,
                appraisalDate: form.dateOfReview || parsedData.appraisalDate || defaultAppraisalData.appraisalDate,
                appraiserDate: parsedData.appraiserDate || form.dateOfReview || defaultAppraisalData.appraiserDate,
                signatureDate: parsedData.signatureDate || form.dateOfReview || defaultAppraisalData.signatureDate,
                actionPlanName: form.staffName || parsedData.actionPlanName || defaultAppraisalData.actionPlanName,
            };
            
            // Update with merged data
            setEditingAppraisalFormId(form.id); // Store the form ID for updating
            setFirstYearAppraisalData(mergedData);
            setFirstYearAppraisalModal(true);
        } else if (form.formType === 'supervision' && (form.formSubType === '1st Year 6th Month' || form.formSubType === '2nd Year 6th Month')) {
            // Open supervision form in its own branded modal
            setReviewFormType('supervision');
            setReviewFormSubType(form.formSubType);
            let supervisionData: any = {};
            if (form.documentationComments) {
                try {
                    const parsed = JSON.parse(form.documentationComments);
                    if (parsed.type === 'supervision' && parsed.data) {
                        supervisionData = parsed.data;
                    } else {
                        supervisionData = parsed;
                    }
                } catch (e) {
                    console.error('Failed to parse supervision data', e);
                }
            }
            setReviewFormData(prev => ({
                ...prev,
                staffName: form.staffName,
                startDate: form.startDate || '',
                dateOfReview: form.dateOfReview,
                documentationComments: form.documentationComments || '',
                superviseeName: supervisionData.superviseeName || form.staffName || '',
                supervisorName: supervisionData.supervisorName || '',
                supervisionDate: supervisionData.supervisionDate || form.dateOfReview || '',
                supervisionFrequency: supervisionData.supervisionFrequency || '',
                agreedActionsLastReview: supervisionData.agreedActionsLastReview || '',
                roleExperience: supervisionData.roleExperience || '',
                newSkillsUsed: supervisionData.newSkillsUsed || '',
                challengesFaced: supervisionData.challengesFaced || '',
                trainingImplementation: supervisionData.trainingImplementation || '',
                personalDevelopment: supervisionData.personalDevelopment || '',
                goalsBeforeNextSupervision: supervisionData.goalsBeforeNextSupervision || '',
                supervisorFeedback: supervisionData.supervisorFeedback || '',
                otherDiscussionAreas: supervisionData.otherDiscussionAreas || '',
                agreedActions: supervisionData.agreedActions || '',
                superviseeSignature: supervisionData.superviseeSignature || form.careStaffSignature || '',
                superviseeSignatureDate: supervisionData.superviseeSignatureDate || form.careStaffDate || '',
                supervisorSignature: supervisionData.supervisorSignature || form.reviewerSignature || '',
                supervisorSignatureDate: supervisionData.supervisorSignatureDate || form.reviewerDate || '',
                biggestAchievement: supervisionData.biggestAchievement || '',
                organisationValues: supervisionData.organisationValues || '',
                remainingChallenges: supervisionData.remainingChallenges || '',
                learningAndDevelopment: supervisionData.learningAndDevelopment || '',
            }));
            setEditingReviewFormId(form.id);
            setSupervisionFormModal(true);
        } else {
            // Open regular review form modal
            setReviewFormType(form.formType as 'review' | 'appraisal' | 'supervision');
            setReviewFormSubType(form.formSubType);

            const thirdMonth = getEmploymentReviewLayout(form.formSubType)
                ? unpackThirdMonthDocumentation(form.documentationComments)
                : null;
            setReviewFormData({
                staffName: form.staffName,
                startDate: form.startDate || '',
                dateOfReview: form.dateOfReview,
                documentationComments: thirdMonth ? thirdMonth.documentation : (form.documentationComments || ''),
                jobPerformanceGrade: form.jobPerformanceGrade || '',
                jobPerformanceReason: form.jobPerformanceReason || '',
                trainingDevelopmentGrade: form.trainingDevelopmentGrade || '',
                trainingDevelopmentReason: form.trainingDevelopmentReason || '',
                communicationSkillsGrade: form.communicationSkillsGrade || '',
                communicationSkillsReason: form.communicationSkillsReason || '',
                attendancePunctualityGrade: form.attendancePunctualityGrade || '',
                attendancePunctualityReason: form.attendancePunctualityReason || '',
                reviewerCommentOverallWork: form.jobPerformanceReason || '',
                reviewerCommentProgressTraining: form.trainingDevelopmentReason || '',
                reviewerCommentTeamWorking: form.communicationSkillsReason || '',
                reviewerCommentAttendance: form.attendancePunctualityReason || '',
                recommendedForReview: form.recommendedForReview || '',
                reviewReasons: form.reviewReasons || '',
                careStaffSignature: form.careStaffSignature || '',
                careStaffDate: form.careStaffDate || '',
                reviewerSignature: form.reviewerSignature || '',
                reviewerDate: form.reviewerDate || '',
                superviseeName: '', supervisorName: '', supervisionDate: '', supervisionFrequency: '',
                agreedActionsLastReview: '', roleExperience: '', newSkillsUsed: '', challengesFaced: '',
                trainingImplementation: '', personalDevelopment: '', goalsBeforeNextSupervision: '',
                supervisorFeedback: '', otherDiscussionAreas: '', agreedActions: '',
                superviseeSignature: '', superviseeSignatureDate: '', supervisorSignature: '', supervisorSignatureDate: '',
                biggestAchievement: '', organisationValues: '', remainingChallenges: '', learningAndDevelopment: '',
                familiesGrade: thirdMonth?.extra.familiesGrade || '',
                familiesComment: thirdMonth?.extra.familiesComment || '',
                timekeepingGrade: thirdMonth?.extra.timekeepingGrade || '',
                timekeepingComment: thirdMonth?.extra.timekeepingComment || '',
                extra3Grade: thirdMonth?.extra.extra3Grade || '',
                extra3Comment: thirdMonth?.extra.extra3Comment || '',
                extra4Grade: thirdMonth?.extra.extra4Grade || '',
                extra4Comment: thirdMonth?.extra.extra4Comment || ''
            });
            setEditingReviewFormId(form.id);
            setReviewFormModal(true);
        }
    };

    const handleReviewFormDelete = (form: any) => {
        openConfirmation(
            'Delete Review Form',
            `Are you sure you want to delete this ${form.formSubType} ${form.formType} form for ${form.staffName}? This action cannot be undone.`,
            async () => {
                try {
                    const token = localStorage.getItem('token');
                    await axios.delete(`/api/v1/staff/review-forms/${form.id}`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    notifications.show({ title: 'Deleted', message: 'Review form deleted successfully', color: '#267FBA' });
                    // Refresh
                    const targetUserId = profile?.user?.id || profile?.id || id;
                    const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    setReviewForms(reviewFormsRes.data);
                } catch (error: any) {
                    notifications.show({ title: 'Error', message: error.response?.data?.message || 'Failed to delete', color: 'red' });
                }
            },
            'Delete',
            'red'
        );
    };

    const handleReviewFormView = (form: any) => {
        // Set view mode to true first
        setIsViewMode(true);
        // Use the same logic as edit but preserve view mode
        handleReviewFormEdit(form, true);
    };

    const confirmDeleteReviewForm = async () => {
        if (!reviewFormToDelete) return;

        try {
            const token = localStorage.getItem('token');
            
            await axios.delete(`/api/v1/staff/review-forms/${reviewFormToDelete.id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            notifications.show({
                title: 'Success',
                message: 'Review form deleted successfully',
                color: '#267FBA',
            });

            // Refresh review forms
            const targetUserId = profile?.user?.id || profile?.id || id;
            const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setReviewForms(reviewFormsRes.data);

            setDeleteReviewFormModal(false);
            setReviewFormToDelete(null);
        } catch (error: any) {
            console.error('Failed to delete review form', error);
            notifications.show({
                title: 'Error',
                message: error.response?.data?.message || 'Failed to delete review form',
                color: 'red',
            });
        }
    };

    const handleDownloadMonthlyReport = async () => {
        if (!monthlyReportMonth || !monthlyReportYear) {
            notifications.show({
                title: 'Error',
                message: 'Please select both month and year',
                color: 'red',
            });
            return;
        }

        setDownloadingMonthlyReport(true);
        try {
            const token = localStorage.getItem('token');
            const targetUserId = profile?.user?.id || profile?.id || id;

            if (!targetUserId) {
                throw new Error('Staff ID not found');
            }

            const response = await axios.get(
                `/api/v1/staff/${targetUserId}/monthly-report?year=${monthlyReportYear}&month=${monthlyReportMonth}`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                    responseType: 'blob',
                }
            );

            // Create blob and download
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            
            const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            const monthName = monthNames[parseInt(monthlyReportMonth) - 1];
            const fileName = `Monthly_Report_${profile?.firstName || 'Staff'}_${profile?.lastName || 'Member'}_${monthName}_${monthlyReportYear}.pdf`;
            
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            notifications.show({
                title: 'Success',
                message: 'Monthly report downloaded successfully',
                color: '#267FBA',
            });
        } catch (error: any) {
            console.error('Failed to download monthly report', error);
            notifications.show({
                title: 'Error',
                message: error.response?.data?.message || error.message || 'Failed to download monthly report',
                color: 'red',
            });
        } finally {
            setDownloadingMonthlyReport(false);
        }
    };

    const handleDownloadEnrollmentReport = async () => {
        if (!profile) {
            notifications.show({
                title: 'Error',
                message: 'Profile not loaded',
                color: 'red',
            });
            return;
        }

        setDownloadingEnrollmentReport(true);
        try {
            const token = localStorage.getItem('token');
            const targetUserId = profile?.user?.id || profile?.id || id;

            if (!targetUserId) {
                throw new Error('Staff ID not found');
            }

            const response = await axios.get(
                `/api/v1/staff/${targetUserId}/enrollment-completion-report`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                    responseType: 'blob',
                }
            );

            // Create blob and download
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            
            const fileName = `Enrolment_Completion_Report_${profile?.firstName || 'Staff'}_${profile?.lastName || 'Member'}.pdf`;
            
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            notifications.show({
                title: 'Success',
                message: 'Enrolment and Completion report downloaded successfully',
                color: '#267FBA',
            });
        } catch (error: any) {
            console.error('Failed to download enrolment report', error);
            notifications.show({
                title: 'Error',
                message: error.response?.data?.message || error.message || 'Failed to download enrolment report',
                color: 'red',
            });
        } finally {
            setDownloadingEnrollmentReport(false);
        }
    };

    const handleDownloadYearlyReport = async () => {
        if (!yearlyReportYear) {
            notifications.show({
                title: 'Error',
                message: 'Please select a year',
                color: 'red',
            });
            return;
        }

        setDownloadingYearlyReport(true);
        try {
            const token = localStorage.getItem('token');
            const targetUserId = profile?.user?.id || profile?.id || id;

            if (!targetUserId) {
                throw new Error('Staff ID not found');
            }

            const response = await axios.get(
                `/api/v1/staff/${targetUserId}/yearly-report?year=${yearlyReportYear}`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                    responseType: 'blob',
                }
            );

            // Create blob and download
            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            
            const fileName = `Yearly_Report_${profile?.firstName || 'Staff'}_${profile?.lastName || 'Member'}_${yearlyReportYear}.pdf`;
            
            link.setAttribute('download', fileName);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            notifications.show({
                title: 'Success',
                message: 'Yearly report downloaded successfully',
                color: '#267FBA',
            });
        } catch (error: any) {
            console.error('Failed to download yearly report', error);
            notifications.show({
                title: 'Error',
                message: error.response?.data?.message || error.message || 'Failed to download yearly report',
                color: 'red',
            });
        } finally {
            setDownloadingYearlyReport(false);
        }
    }; 

    const handleViewReport = async (type: 'monthly' | 'yearly') => {
        try {
            const token = localStorage.getItem('token');
            const targetUserId = profile?.user?.id || profile?.id || id;

            if (!targetUserId) {
                throw new Error('Staff ID not found');
            }

            let url = '';
            if (type === 'monthly') {
                if (!monthlyReportMonth || !monthlyReportYear) {
                    notifications.show({
                        title: 'Error',
                        message: 'Please select both month and year',
                        color: 'red',
                    });
                    return;
                }
                url = `/api/v1/staff/${targetUserId}/monthly-report?year=${monthlyReportYear}&month=${monthlyReportMonth}`;
            } else {
                if (!yearlyReportYear) {
                    notifications.show({
                        title: 'Error',
                        message: 'Please select a year',
                        color: 'red',
                    });
                    return;
                }
                url = `/api/v1/staff/${targetUserId}/yearly-report?year=${yearlyReportYear}`;
            }

            // Fetch the PDF as blob
            const response = await axios.get(url, {
                headers: { Authorization: `Bearer ${token}` },
                responseType: 'blob',
            });

            const blob = new Blob([response.data], { type: 'application/pdf' });
            const blobUrl = window.URL.createObjectURL(blob);
            setViewingReport({ type, url: blobUrl });
        } catch (error: any) {
            console.error('Failed to load report', error);
            notifications.show({
                title: 'Error',
                message: error.response?.data?.message || error.message || 'Failed to load report',
                color: 'red',
            });
        }
    };

    const handleReviewFormDownload = (form: any) => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;
        printWindow.document.write(buildReviewFormDocumentHtml(form));
        printWindow.document.close();
        setTimeout(() => printWindow.print(), 250);
    };

    const openReviewDocument = (form: any) => {
        setReviewDocumentHtml(buildReviewFormDocumentHtml(form));
    };


    const handleSaveProfile = async (profileOverride?: any): Promise<boolean> => {
        setSaveLoading(true);
        try {
            const data = profileOverride ?? profile;
            const token = localStorage.getItem('token');
            const targetUserId = data.user?.id || data.id;
            let endpoint = '/api/v1/staff/me';

            if (hasDashboardAccess() && targetUserId) {
                endpoint = `/api/v1/staff/${targetUserId}`;
            }

            const toDateOrNull = (v: unknown) => {
                if (v === null || v === undefined || v === '') return null;
                const s = String(v).slice(0, 10);
                return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
            };

            const permittedPayload: any = {
                firstName: data.firstName,
                lastName: data.lastName,
                middleName: data.middleName,
                title: data.title,
                phoneNumber: data.phoneNumber,
                email: data.email,
                department: data.department,
                employmentStatus: data.employmentStatus,
                ilccsNumber: data.ilccsNumber,
                lcaNumber: data.lcaNumber,
                startDate: toDateOrNull(data.startDate),
                inductionDate: toDateOrNull(data.inductionDate),
                rapidInductionDate: toDateOrNull(data.rapidInductionDate),
                dateOfBirth: toDateOrNull(data.dateOfBirth),
                niNumber: data.niNumber || null,
                gender: data.gender?.trim() || null,
                nextOfKinName: data.nextOfKinName?.trim() || null,
                nextOfKinNumber: data.nextOfKinNumber?.trim() || null,
                passportNumber: data.passportNumber?.trim() || null,
                passportIssuingAuthority: data.passportIssuingAuthority?.trim() || null,
                passportExpiry: toDateOrNull(data.passportExpiry),
                isUkNational: data.isUkNational ?? null,
                isEeaNational: data.isEeaNational ?? null,
                visaType: data.visaType?.trim() || null,
                visaOrBrpNumber: data.visaOrBrpNumber?.trim() || null,
                townOfBirth: data.townOfBirth?.trim() || null,
                countyOfBirth: data.countyOfBirth?.trim() || null,
                countryOfBirth: data.countryOfBirth?.trim() || null,
                nationalityAtBirth: data.nationalityAtBirth?.trim() || null,
                currentNationality: data.currentNationality?.trim() || null,
                visaExpiryDate: toDateOrNull(data.visaExpiryDate),
                shareCode: data.shareCode?.trim() || null,
                rightToWorkStatus: data.rightToWorkStatus?.trim() || null,
                shareCodeGeneratedDate: toDateOrNull(data.shareCodeGeneratedDate),
                rightToWorkCheckCompleted: data.rightToWorkCheckCompleted ?? false,
                rightToWorkCheckDate: data.rightToWorkCheckCompleted
                    ? toDateOrNull(data.rightToWorkCheckDate)
                    : null,
                rightToWorkCheckExpiryDate: data.rightToWorkCheckCompleted
                    ? toDateOrNull(data.rightToWorkCheckExpiryDate)
                    : null,
                furtherIsUkNational: data.furtherIsUkNational ?? null,
                furtherIsEeaNational: data.furtherIsEeaNational ?? null,
                furtherVisaType: data.furtherVisaType?.trim() || null,
                furtherVisaOrBrpNumber: data.furtherVisaOrBrpNumber?.trim() || null,
                furtherVisaExpiryDate: toDateOrNull(data.furtherVisaExpiryDate),
                furtherShareCodeGeneratedDate: toDateOrNull(data.furtherShareCodeGeneratedDate),
                furtherRightToWorkCheckCompleted: data.furtherRightToWorkCheckCompleted ?? false,
                furtherRightToWorkCheckDate: data.furtherRightToWorkCheckCompleted
                    ? toDateOrNull(data.furtherRightToWorkCheckDate)
                    : null,
                furtherRightToWorkCheckExpiryDate: data.furtherRightToWorkCheckCompleted
                    ? toDateOrNull(data.furtherRightToWorkCheckExpiryDate)
                    : null,
            };

            await axios.put(endpoint, permittedPayload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const refetchEndpoint =
                window.location.pathname.includes('/me') || !id ? '/api/v1/staff/me' : `/api/v1/staff/${id}`;
            const profileRes = await axios.get(refetchEndpoint, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setProfile(profileRes.data);

            notifications.show({
                title: 'Profile Updated',
                message: 'Your profile changes have been saved successfully.',
                color: '#267FBA',
                icon: <Check size={16} />,
            });
            return true;
        } catch (error: any) {
            console.error('Save failed', error);
            
            // Handle 401 Unauthorized - token expired or invalid
            if (error.response?.status === 401) {
                notifications.show({
                    title: 'Unauthorized',
                    message: 'Your session has expired. Please login again.',
                    color: 'red',
                });
                // Clear token and redirect to login
                localStorage.removeItem('token');
                localStorage.removeItem('role');
                setTimeout(() => {
                    window.location.href = '/login';
                }, 1500);
            } else if (error.response?.status === 403) {
                notifications.show({
                    title: 'Forbidden',
                    message: 'You do not have permission to save this profile. Please ensure you have the correct permissions.',
                    color: 'red',
                });
            } else if (error.response?.status === 400) {
                // Bad Request - validation errors
                const raw = error.response?.data?.message || error.response?.data?.error || 'Validation error. Please check your input.';
                const errorMessage = Array.isArray(raw) ? raw.join(', ') : String(raw);
                notifications.show({
                    title: 'Validation Error',
                    message: errorMessage,
                    color: 'red',
                });
            } else {
                // Show the actual error message from the API if available
                const errorMessage = error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to save changes.';
                notifications.show({
                    title: 'Error',
                    message: errorMessage,
                    color: 'red'
                });
            }
            return false;
        } finally {
            setSaveLoading(false);
        }
    };

    const handleProfileChange = (field: string, value: any) => {
        setProfile((prev: any) => ({
            ...prev,
            [field]: value
        }));
    };

    // --- ENROLLMENT UPDATE LOGIC WITH SUB-MODULE SUPPORT ---
    const updateEnrollmentRecord = async (courseName: string, enrollmentDate: string | null, subModule: string | null = null) => {
        const token = localStorage.getItem('token');
        const userId = profile.user?.id || profile.id;

        await axios.patch(`/api/v1/training/staff/${userId}/record`, {
            courseName: courseName,
            enrollmentDate: enrollmentDate,
            subModule: subModule // Now supported by backend
        }, { headers: { Authorization: `Bearer ${token}` } });

        // Refetch records
        const trainingRes = await axios.get(`/api/v1/training/staff/${userId}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        setTrainingRecords(trainingRes.data);
        notifications.show({ title: 'Updated', message: 'Enrolment date updated', color: '#267FBA' });
    };

    // Called when admin changes date in the cell
    const handleEnrollmentSave = async (courseName: string, newDate: string | null, subModules: string[]) => {
        // If we are clearing the date (newDate is null), no need to ask for sub-module
        if (newDate && subModules && subModules.length > 0) {
            setPendingEnrollment({ courseName, date: newDate, subModules });
            setSelectedSubModule(null); // Reset
            setSubModuleModalOpen(true);
        } else {
            // No sub-modules or clearing date -> Direct update
            await updateEnrollmentRecord(courseName, newDate, null);
        }
    };

    const confirmSubModuleEnrollment = async () => {
        if (!pendingEnrollment) return;

        setEnrollmentLoading(true);
        try {
            await updateEnrollmentRecord(pendingEnrollment.courseName, pendingEnrollment.date, selectedSubModule);
            setSubModuleModalOpen(false);
            setPendingEnrollment(null);
        } catch (error) {
            console.error('Failed to update enrolment with sub-module', error);
            notifications.show({ title: 'Error', message: 'Failed to save enrolment', color: 'red' });
        } finally {
            setEnrollmentLoading(false);
        }
    };

    const handleDeleteRecord = async (recordId: string) => {
        try {
            const token = localStorage.getItem('token');
            const userId = profile.user?.id || profile.id;
            await axios.delete(`/api/v1/training/staff/${userId}/record/${recordId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            notifications.show({ title: 'Success', message: 'Enrolment removed', color: '#267FBA' });

            // Refresh
            const trainingRes = await axios.get(`/api/v1/training/staff/${userId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setTrainingRecords(trainingRes.data);
        } catch (err) {
            notifications.show({ title: 'Error', message: 'Failed to delete record', color: 'red' });
        }
    };

    const handleMarkComplete = async (courseItem: any, existingCert: any, subModule: string | null = null) => {
        try {
            const token = localStorage.getItem('token');
            let certId = existingCert?.id;
            const userId = profile.user?.id || profile.id;

            if (!certId) {
                // Create the record first
                const createRes = await axios.post('/api/v1/certificates', {
                    userId: userId,
                    courseName: courseItem.course || courseItem.title,
                    provider: courseItem.provider,
                    monthNumber: courseItem.month,
                    subModule: subModule // Sending subModule to backend so it's saved in entity
                }, { headers: { Authorization: `Bearer ${token}` } });
                certId = createRes.data.id;
            }

            // Mark Complete
            await axios.patch(`/api/v1/certificates/${certId}/complete`, { subModule }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            notifications.show({ title: 'Success', message: 'Certificate generated successfully.', color: '#267FBA' });

            // Refresh certificates
            const certResponse = await axios.get(`/api/v1/certificates/staff/${userId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setCertificates(certResponse.data.flatMap((g: any) => g.certificates));

            // Refresh Training Records
            const trainingRes = await axios.get(`/api/v1/training/staff/${userId}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setTrainingRecords(trainingRes.data);

        } catch (error) {
            console.error(error);
            let message = 'Failed to generate certificate.';
            if (axios.isAxiosError(error)) {
                const m = error.response?.data?.message;
                if (Array.isArray(m)) message = m.join(', ');
                else if (typeof m === 'string' && m.trim()) message = m;
            }
            notifications.show({ title: 'Error', message, color: 'red' });
        }
    };

    const handleMarkIncomplete = async (certificateId: string) => {
        try {
            const token = localStorage.getItem('token');
            const userId = profile.user?.id || profile.id;
            
            await axios.patch(`/api/v1/certificates/${certificateId}/incomplete`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });

            notifications.show({ title: 'Updated', message: 'Certificate marked as incomplete.', color: 'blue' });

            // Refresh
            const certResponse = await axios.get(`/api/v1/certificates/staff/${userId}`, { headers: { Authorization: `Bearer ${token}` } });
            setCertificates(certResponse.data.flatMap((g: any) => g.certificates));
            const trainingRes = await axios.get(`/api/v1/training/staff/${userId}`, { headers: { Authorization: `Bearer ${token}` } });
            setTrainingRecords(trainingRes.data);

        } catch (error) {
            notifications.show({ title: 'Error', message: 'Failed to update status.', color: 'red' });
        }
    };

    const fetchCertificateViewToken = async (certificateId: string, token: string) => {
        const response = await axios.post(`/api/v1/certificates/${certificateId}/view-token`, {}, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return response.data.token as string;
    };

    const resolveCertificateViewerUrl = async (certificateId: string, token: string) => {
        // Retry once when stream token expires between token issue and stream request.
        for (let attempt = 0; attempt < 2; attempt++) {
            const viewToken = await fetchCertificateViewToken(certificateId, token);
            const streamUrl = `/api/v1/certificates/${certificateId}/stream?token=${viewToken}`;
            try {
                const streamResponse = await axios.get(streamUrl, { responseType: 'blob' });
                const contentType =
                    (streamResponse.headers['content-type'] as string) || 'application/pdf';
                return window.URL.createObjectURL(
                    new Blob([streamResponse.data], { type: contentType }),
                );
            } catch (streamErr: any) {
                if (streamErr?.response?.status === 401 && attempt === 0) {
                    continue;
                }
                throw streamErr;
            }
        }
        throw new Error('Could not create certificate stream URL');
    };

    const handleCertificateAction = async (certificateId: string, courseName: string, action: 'view' | 'download') => {
        if (action === 'download' && !isAdmin) {
            notifications.show({
                title: 'Action Restricted',
                message: 'Direct downloads are disabled for security. Please use the "View" option.',
                color: 'orange'
            });
            return;
        }

        if (!certificateId || certificateId === 'undefined') {
            notifications.show({
                title: 'Certificate unavailable',
                message: 'Certificate is not available yet. Please complete the course first, then try again.',
                color: 'orange',
            });
            return;
        }

        try {
            setCertLoading(true);
            const token = localStorage.getItem('token');

            if (action === 'view') {
                const viewerUrl = await resolveCertificateViewerUrl(certificateId, token || '');

                setViewingCert({ id: certificateId, title: courseName, url: viewerUrl });
                setShowCertModal(true);
                setIsSecureVisible(true);
            } else if (action === 'download' && isAdmin) {
                const response = await axios.get(`/api/v1/certificates/${certificateId}/download`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                    responseType: 'blob'
                });
                const url = window.URL.createObjectURL(new Blob([response.data]));
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', `${courseName.replace(/\s/g, '_')}_Certificate.pdf`);
                document.body.appendChild(link);
                link.click();
                link.parentNode?.removeChild(link);
                window.URL.revokeObjectURL(url);
            }
        } catch (error: any) {
            console.error('Certificate action failed:', error);
            let message = 'Could not process certificate request.';
            const apiMsg = error.response?.data?.message;
            if (typeof apiMsg === 'string' && apiMsg.trim()) {
                message = apiMsg;
            } else if (Array.isArray(apiMsg)) {
                message = apiMsg.join(', ');
            } else if (error.response?.status === 400) {
                message =
                    'Certificate is not completed yet. Please complete the certificate first, then generate it.';
            } else if (error.response?.status === 403) {
                message =
                    'Certificate access denied. Please confirm certificate status is Completed and belongs to this account.';
            } else if (error.response?.status === 401) {
                message = 'Certificate view token expired. Please click View again.';
            } else if (error.response?.status === 404 || error.response?.status === 500) {
                message = 'Certificate is not available.';
            }

            notifications.show({
                title: 'Error',
                message: message,
                color: 'red'
            });
        } finally {
            setCertLoading(false);
        }
    };

    if (loading) return <Center py="xl" mih={240}><Text>Loading Profile...</Text></Center>;

    if (!profile && hasDashboardAccess() && (window.location.pathname.includes('/me') || !id)) {
        return (
            <Center py="xl" mih={240}>
                <Stack align="center">
                    <Title order={3}>Admin View</Title>
                    <Text>Admins do not have a public staff profile.</Text>
                    <Button component={Link} to="/dashboard" variant="light">Go to Dashboard</Button>
                </Stack>
            </Center>
        );
    }

    if (!profile) return <Center py="xl" mih={240}><Text>Profile not found.</Text></Center>;

    const staffName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || profile.firstName || 'Staff';
    const staffRole = profile.department?.trim() || 'Job type not set';
    const resetTargetUserId =
        profile.user && typeof profile.user.id === 'string' ? profile.user.id : (id ?? '');
    const resetTargetEmail =
        profile.user && typeof profile.user.email === 'string' ? profile.user.email : '';
    const viewingOwnProfile =
        id === 'me' ||
        window.location.pathname.includes('/me') ||
        resetTargetUserId === localStorage.getItem('userId');
    const showResetPassword = canManage && !viewingOwnProfile && resetTargetUserId.length > 0;

    return (
        <Box p={{ base: 'md', sm: 'lg', md: 'xl' }} bg="#F8F9FA" style={{ minHeight: '100%', width: '100%', overflowX: 'hidden', paddingBottom: 32 }}>
            <Group mb="md" justify="flex-start">
                <Button
                    variant="light"
                    color="brandGreen"
                    size="sm"
                    leftSection={<ArrowLeft size={16} />}
                    onClick={() => {
                        if (location.key === 'default') {
                            navigate(
                                window.location.pathname.includes('/me')
                                    ? '/dashboard'
                                    : '/dashboard/staff',
                            );
                            return;
                        }
                        navigate(-1);
                    }}
                    styles={{
                        root: {
                            fontWeight: 700,
                        },
                    }}
                >
                    Back
                </Button>
            </Group>
            <style>{`
                .tab-personal[data-active] { background-color: #139639 !important; color: white !important; box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important; }
                .tab-training[data-active] { background-color: #267FBA !important; color: white !important; box-shadow: 0 4px 12px rgba(38, 127, 186, 0.3) !important; }
                .tab-certificates[data-active] { background-color: #267FBA !important; color: white !important; box-shadow: 0 4px 12px rgba(38, 127, 186, 0.3) !important; }
                .tab-work-performance[data-active] { background-color: #C62828 !important; color: white !important; box-shadow: 0 4px 12px rgba(198, 40, 40, 0.3) !important; }
                .tab-monthly-report[data-active] { background-color: #00897B !important; color: white !important; box-shadow: 0 4px 12px rgba(0, 137, 123, 0.3) !important; }
                .tab-recruitment[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
                .tab-dbs[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
                .tab-inhouse-training[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
                .tab-hr-notes[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
                .tab-leave-attendance[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
                .tab-payroll[data-active] {
                    background-color: #139639 !important;
                    color: white !important;
                    border-color: #139639 !important;
                    box-shadow: 0 4px 12px rgba(19, 150, 57, 0.3) !important;
                }
            `}</style>
            <Container size="xl" p={0} style={{ width: '100%', maxWidth: '100%' }}>
                {/* Profile Banner */}
                <Paper
                    p={{ base: 'md', sm: 'lg', md: 'xl' }}
                    radius={24}
                    mb={{ base: 'md', sm: 'lg', md: 'xl' }}
                    style={{
                        background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                        border: 'none',
                        boxShadow: '0 10px 40px rgba(19, 150, 57, 0.3)',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                >
                    <Box style={{
                        position: 'absolute',
                        top: -40,
                        right: -40,
                        width: '300px',
                        height: '300px',
                        background: 'radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%)',
                        borderRadius: '50%'
                    }} />

                    <Group gap={40} align="center" justify="space-between" wrap="wrap" style={{ position: 'relative', zIndex: 1 }}>
                        <Group gap={40} align="center">
                        <Box style={{ position: 'relative' }}>
                            <Avatar
                                size={96}
                                radius={96}
                                src={profilePictureUrl || null}
                                variant="filled"
                                styles={{
                                    root: {
                                        background: profilePictureUrl ? 'transparent' : 'rgba(0,0,0,0.2)',
                                        border: '4px solid rgba(255,255,255,0.3)',
                                        boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
                                        backdropFilter: 'blur(4px)',
                                        objectFit: 'cover'
                                    },
                                    placeholder: {
                                        color: 'white',
                                        fontSize: '48px',
                                        fontWeight: 800,
                                        textShadow: '0 2px 10px rgba(0,0,0,0.3)'
                                    },
                                    image: {
                                        objectFit: 'cover'
                                    }
                                }}
                            >
                                {!profilePictureUrl && profile.firstName?.[0]}{!profilePictureUrl && profile.lastName?.[0]}
                            </Avatar>
                            {(isAdmin || id === 'me' || window.location.pathname.includes('/me')) && (
                                <FileButton
                                    onChange={async (file) => {
                                        if (!file) return;
                                        try {
                                            const token = localStorage.getItem('token');
                                            const formData = new FormData();
                                            formData.append('file', file);
                                            
                                            // Determine target ID: if viewing own profile, use profile.user?.id, otherwise use id
                                            const targetId = (id === 'me' || window.location.pathname.includes('/me')) ? profile.user?.id : id;
                                            await axios.post(`/api/v1/staff/${targetId}/profile-picture`, formData, {
                                                headers: {
                                                    Authorization: `Bearer ${token}`,
                                                    'Content-Type': 'multipart/form-data'
                                                }
                                            });
                                            
                                            notifications.show({
                                                title: 'Success',
                                                message: 'Profile picture uploaded successfully',
                                                color: '#267FBA'
                                            });
                                            
                                            // Refresh profile data — new profilePicture key triggers the avatar effect.
                                            let endpoint = '';
                                            if (window.location.pathname.includes('/me') || !id) {
                                                endpoint = '/api/v1/staff/me';
                                            } else {
                                                endpoint = `/api/v1/staff/${targetId}`;
                                            }
                                            const profileRes = await axios.get(endpoint, {
                                                headers: { Authorization: `Bearer ${token}` }
                                            });
                                            setProfile(profileRes.data);
                                        } catch (error: any) {
                                            notifications.show({
                                                title: 'Error',
                                                message: error.response?.data?.message || 'Failed to upload profile picture',
                                                color: 'red'
                                            });
                                        }
                                    }}
                                    accept="image/png,image/jpeg,image/jpg,image/gif"
                                >
                                    {(props) => (
                                        <Tooltip label="Upload Profile Picture" withArrow position="bottom">
                                            <ActionIcon
                                                {...props}
                                                variant="filled"
                                                radius="xl"
                                                size={36}
                                                style={{
                                                    position: 'absolute',
                                                    bottom: 8,
                                                    right: 8,
                                                    background: '#139639',
                                                    border: '4px solid #005680',
                                                    boxShadow: '0 4px 10px rgba(0,0,0,0.2)',
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                <Camera size={18} />
                                            </ActionIcon>
                                        </Tooltip>
                                    )}
                                </FileButton>
                            )}
                            {!(isAdmin || id === 'me' || window.location.pathname.includes('/me')) && (
                            <Tooltip label="Verified Active Staff" withArrow position="bottom">
                                <ThemeIcon
                                    variant="filled"
                                    radius="xl"
                                    size={36}
                                    style={{
                                        position: 'absolute',
                                        bottom: 8,
                                        right: 8,
                                        background: '#267FBA',
                                        border: '4px solid #005680',
                                        boxShadow: '0 4px 10px rgba(0,0,0,0.2)'
                                    }}
                                >
                                    <ShieldCheck size={18} />
                                </ThemeIcon>
                            </Tooltip>
                            )}
                        </Box>

                        <Stack gap={12}>
                            <Box>
                                <Group gap="sm" align="center" mb={4}>
                                    <Title order={1} size={36} fw={900} c="white" style={{ lineHeight: 1, textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>{staffName}</Title>
                                    <Badge
                                        variant="filled"
                                        size="lg"
                                        radius="sm"
                                        py={4}
                                        style={{ background: 'rgba(255,255,255,0.2)', color: 'white', backdropFilter: 'blur(4px)' }}
                                    >
                                        {staffRole}
                                    </Badge>
                                </Group>
                                <Group gap={6}>
                                    <User size={16} color="rgba(255,255,255,0.7)" />
                                    <Text size="md" fw={600} c="white" opacity={0.8}>Lets Care All Staff Member</Text>
                                </Group>
                            </Box>

                            <Group gap="xl" mt={6}>
                                <Group gap={10}>
                                    <ThemeIcon variant="filled" color="rgba(255,255,255,0.2)" size="xl" radius="md">
                                        <Briefcase size={20} color="white" />
                                    </ThemeIcon>
                                    <Box>
                                        <Text size="sm" fw={700} c="white" opacity={0.7} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Staff Number</Text>
                                        <Text size="md" fw={900} c="white">{profile.lcaNumber || 'N/A'}</Text>
                                    </Box>
                                </Group>

                                <Divider orientation="vertical" color="rgba(255,255,255,0.2)" />

                                <Group gap={10}>
                                    <ThemeIcon variant="filled" color="rgba(38, 127, 186, 0.8)" size="xl" radius="md">
                                        <Check size={20} color="white" />
                                    </ThemeIcon>
                                    <Box>
                                        <Text size="sm" fw={700} c="white" opacity={0.7} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Status</Text>
                                        <Badge
                                            size="sm"
                                            color={employmentStatusBadgeColor(profile.employmentStatus)}
                                            variant="filled"
                                        >
                                            {employmentStatusLabel(profile.employmentStatus)}
                                        </Badge>
                                    </Box>
                                </Group>
                            </Group>
                        </Stack>
                        </Group>
                        {showResetPassword && (
                            <Button
                                variant="white"
                                color="red"
                                leftSection={<Lock size={16} />}
                                onClick={() => setResetPasswordOpen(true)}
                            >
                                Reset Password
                            </Button>
                        )}
                    </Group>
                </Paper>
                {showResetPassword && (
                    <ResetPasswordModal
                        opened={resetPasswordOpen}
                        onClose={() => setResetPasswordOpen(false)}
                        userId={resetTargetUserId}
                        fullName={staffName}
                        email={resetTargetEmail}
                    />
                )}

                <Tabs value={activeTab} onChange={setActiveTab} variant="pills" radius="xl" keepMounted={false} styles={{
                    tab: {
                        transition: 'all 0.2s ease',
                        fontWeight: 700,
                        fontSize: '15px',
                        padding: '12px 24px',
                        color: '#6c757d',
                        '&:hover': {
                            backgroundColor: '#F1F3F5',
                        },
                    },
                    list: {
                        backgroundColor: 'white',
                        padding: '6px',
                        borderRadius: '16px',
                        border: '1px solid #E9ECEF',
                        gap: '8px',
                        display: 'inline-flex'
                    }
                }}>
                    <Tabs.List 
                        mb="xl"
                        style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}
                    >
                        <Tabs.Tab 
                            value="personal" 
                            leftSection={<User size={18} />}
                            className="tab-personal"
                        >
                            Personal Details
                        </Tabs.Tab>
                        <Tabs.Tab 
                            value="training" 
                            leftSection={<FileSpreadsheet size={18} />}
                            className="tab-training"
                        >
                            Training Plan
                        </Tabs.Tab>
                        {canViewInHouseTraining && (
                        <Tabs.Tab 
                            value="inhouse-training" 
                            leftSection={<ClipboardList size={18} />}
                            className="tab-inhouse-training"
                        >
                            In-House Training Plan
                        </Tabs.Tab>
                        )}
                        <Tabs.Tab 
                            value="certificates" 
                            leftSection={<FileCheck size={18} />}
                            className="tab-certificates"
                        >
                            Certificates
                        </Tabs.Tab>
                        <Tabs.Tab 
                            value="dbs" 
                            leftSection={<Shield size={18} />}
                            className="tab-dbs"
                        >
                            DBS
                        </Tabs.Tab>
                        {canManage && (
                        <Tabs.Tab 
                            value="recruitment" 
                            leftSection={<ClipboardCheck size={18} />}
                            className="tab-recruitment"
                        >
                            Recruitment
                        </Tabs.Tab>
                        )}
                        {canViewHrNotes && (
                        <Tabs.Tab 
                            value="hr-notes" 
                            leftSection={<Lock size={18} />}
                            className="tab-hr-notes"
                        >
                            HR Notes
                        </Tabs.Tab>
                        )}
                        <Tabs.Tab 
                            value="leave-attendance" 
                            leftSection={<Calendar size={18} />}
                            className="tab-leave-attendance"
                        >
                            Leave & Attendance
                        </Tabs.Tab>
                        {canViewPayroll && (
                        <Tabs.Tab 
                            value="payroll" 
                            leftSection={<Banknote size={18} />}
                            className="tab-payroll"
                        >
                            Payroll
                        </Tabs.Tab>
                        )}
                        <Tabs.Tab 
                            value="work-performance" 
                            leftSection={<Briefcase size={18} />}
                            className="tab-work-performance"
                        >
                            Work and Performance
                        </Tabs.Tab>
                        <Tabs.Tab 
                            value="monthly-report" 
                            leftSection={<FileText size={18} />}
                            className="tab-monthly-report"
                        >
                            Reports
                        </Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="personal">
                        <PersonalInformationTab
                            profile={profile}
                            onProfileChange={handleProfileChange}
                            onProfileReplace={(next) => setProfile(next)}
                            onSave={handleSaveProfile}
                        />
                    </Tabs.Panel>

                    <Tabs.Panel value="dbs">
                        <DbsTab profile={profile} />
                    </Tabs.Panel>

                    {canManage && (
                    <Tabs.Panel value="recruitment">
                        <RecruitmentTab
                            profile={profile}
                            onEmploymentStatusChange={(status) =>
                                setProfile((p: typeof profile) => (p ? { ...p, employmentStatus: status } : p))
                            }
                        />
                    </Tabs.Panel>
                    )}

                    {canViewHrNotes && (
                    <Tabs.Panel value="hr-notes">
                        <HrNotesTab profile={profile} />
                    </Tabs.Panel>
                    )}

                    <Tabs.Panel value="leave-attendance">
                        <LeaveAttendanceTab profile={profile} />
                    </Tabs.Panel>

                    {canViewPayroll && (
                    <Tabs.Panel value="payroll">
                        <PayrollTab profile={profile} />
                    </Tabs.Panel>
                    )}

                    <Tabs.Panel value="training">
                        <Box mb="xl">
                            <Box 
                                p="lg" 
                                mb="md"
                                style={{ 
                                    background: 'linear-gradient(135deg, #267FBA 0%, #1d6a9e 100%)',
                                    borderRadius: '16px',
                                    display: 'inline-block',
                                    minWidth: '100%',
                                    boxShadow: '0 4px 12px rgba(38, 127, 186, 0.2)'
                                }}
                            >
                                <Group justify="space-between" align="center">
                                    <Group gap="md">
                                        <ThemeIcon 
                                            variant="filled" 
                                            size={48} 
                                            radius="md"
                                            style={{ 
                                                background: 'rgba(255, 255, 255, 0.2)',
                                                backdropFilter: 'blur(10px)',
                                                border: '1px solid rgba(255, 255, 255, 0.3)'
                                            }}
                                        >
                                            <FileSpreadsheet size={24} color="white" />
                                        </ThemeIcon>
                                        <Box>
                                            <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '1px' }}>
                                                Staff Development Tracker
                                            </Text>
                                            <Text size="sm" c="rgba(255,255,255,0.9)" fw={500} mt={4}>
                                                {isAdmin ? 'Manage assigned courses.' : 'My enrolled and completed courses.'}
                                            </Text>
                                        </Box>
                                    </Group>
                                    {/* Month dropdown - visible to both admin and staff (read-only for staff) */}
                                    <Select
                                        value={selectedTrainingMonth}
                                        onChange={setSelectedTrainingMonth}
                                        data={[
                                            { value: 'specialist', label: 'Specialist' },
                                            { value: 'other', label: 'Other' },
                                            ...Array.from({ length: 12 }, (_, i) => ({ value: (i + 1).toString(), label: `Month ${i + 1}` }))
                                        ]}
                                        allowDeselect={false}
                                        leftSection={<Calendar size={18} />}
                                        w={200}
                                        styles={{
                                            input: {
                                                background: 'rgba(255, 255, 255, 0.2)',
                                                border: '1px solid rgba(255, 255, 255, 0.3)',
                                                color: 'white',
                                                fontWeight: 700,
                                                backdropFilter: 'blur(4px)',
                                                '&::placeholder': { color: 'rgba(255,255,255,0.7)' }
                                            },
                                            dropdown: {
                                                background: 'white'
                                            }
                                        }}
                                    />
                                </Group>
                            </Box>

                            <Paper 
                                p="xl" 
                                radius="24" 
                                withBorder={false}
                                style={{ 
                                    background: 'linear-gradient(135deg, #ffffff 0%, #f8f9fa 100%)',
                                    boxShadow: '0 4px 20px rgba(19, 150, 57, 0.12)',
                                }}
                            >
                                <Table.ScrollContainer minWidth={1280}>
                                <Table verticalSpacing="md" style={{ borderCollapse: 'separate', borderSpacing: '0 12px', minWidth: 1280 }}>
                                    <Table.Thead>
                                        <Table.Tr>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none', 
                                                    paddingLeft: 20,
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px',
                                                    borderRadius: '12px 0 0 12px'
                                                }}
                                            >
                                                Course Name
                                            </Table.Th>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px',
                                                    whiteSpace: 'nowrap',
                                                    minWidth: 150,
                                                }}
                                            >
                                                Type
                                            </Table.Th>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px'
                                                }}
                                            >
                                                Enrolment Date
                                            </Table.Th>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px'
                                                }}
                                            >
                                                Completion Date
                                            </Table.Th>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px',
                                                    whiteSpace: 'nowrap',
                                                    minWidth: 180,
                                                }}
                                            >
                                                Status
                                            </Table.Th>
                                            <Table.Th 
                                                style={{ 
                                                    border: 'none',
                                                    background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                    color: 'white',
                                                    fontWeight: 800,
                                                    fontSize: '14px',
                                                    textTransform: 'uppercase',
                                                    letterSpacing: '0.5px',
                                                    whiteSpace: 'nowrap',
                                                    minWidth: 180,
                                                }}
                                            >
                                                Due
                                            </Table.Th>
                                            {canManage && (
                                                <Table.Th 
                                                    style={{ 
                                                        border: 'none',
                                                        background: 'linear-gradient(135deg, #139639 0%, #0e7a2d 100%)',
                                                        color: 'white',
                                                        fontWeight: 800,
                                                        fontSize: '14px',
                                                        textTransform: 'uppercase',
                                                        letterSpacing: '0.5px',
                                                        borderRadius: '0 12px 12px 0'
                                                    }}
                                                >
                                                    Actions
                                                </Table.Th>
                                            )}
                                        </Table.Tr>
                                    </Table.Thead>
                                <Table.Tbody>
                                    {allCourses
                                        .filter(course => {
                                            // Use the same filtering logic for both admin and staff
                                            // Both admin and staff can filter by selected month
                                            const filterVal = selectedTrainingMonth || '1';

                                            // 1. Specialist Filter
                                            if (filterVal === 'specialist') {
                                                return course.categories.includes('specialist');
                                            }

                                            // 2. Other Filter
                                            if (filterVal === 'other') {
                                                return course.categories.includes('other');
                                            }

                                            // 3. Month Filter (1-12)
                                            // Must be strictly that month AND (Mandatory OR Additional)
                                            const courseMonth = (course.month || 0).toString();
                                            const isMonthMatch = courseMonth === filterVal;
                                            const isCategoryMatch = course.categories.includes('mandatory') || course.categories.includes('additional');

                                            return isMonthMatch && isCategoryMatch;
                                        })
                                        .flatMap((course) => {
                                            const courseRecords = trainingRecords.filter(r => r.courseName === course.title);
                                            // Explicit typing for rowsToRender
                                            const rowsToRender: any[] = [];

                                            // 1. Add rows for existing records
                                            courseRecords.forEach((record, recordIdx) => {
                                                rowsToRender.push({
                                                    type: 'existing',
                                                    record: record,
                                                    key: `${course.title}-existing-${record.id || recordIdx}`
                                                });
                                            });

                                            // 2. Add an empty "Pending" row if:
                                            //    - There are NO records at all (standard initial state)
                                            //    - OR It is Admin view AND it is an 'other' course (to allow adding DIFFERENT sub-modules)
                                            //    FIX: Prevent "Pending" row from appearing for Staff if they are already enrolled.
                                            if (courseRecords.length === 0 || (isAdmin && course.categories.includes('other'))) {
                                                rowsToRender.push({
                                                    type: 'new',
                                                    record: null,
                                                    key: `${course.title}-new`
                                                });
                                            }

                                            return rowsToRender.map((rowItem) => {
                                                const record = rowItem.record;
                                                const isCompleted = record?.status === 'COMPLETED';

                                                return (
                                                    <Table.Tr
                                                        key={rowItem.key}
                                                        style={{
                                                            background: isCompleted 
                                                                ? 'linear-gradient(135deg, #e6f5eb 0%, #e6f5eb 100%)'
                                                                : 'linear-gradient(135deg, #FFF3E0 0%, #FFF8F0 100%)',
                                                            borderRadius: 12,
                                                            boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
                                                            transition: 'all 0.2s ease'
                                                        }}
                                                        onMouseEnter={(e) => {
                                                            e.currentTarget.style.transform = 'translateY(-2px)';
                                                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                                                        }}
                                                        onMouseLeave={(e) => {
                                                            e.currentTarget.style.transform = 'translateY(0)';
                                                            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.05)';
                                                        }}
                                                    >
                                                        <Table.Td 
                                                            fw={700} 
                                                            c="dark.8" 
                                                            style={{ 
                                                                border: 'none', 
                                                                paddingLeft: 20, 
                                                                verticalAlign: 'middle',
                                                                fontSize: '15px'
                                                            }}
                                                        >
                                                            {course.title}
                                                            {/* If record has a sub-module, show it. Else show list if available */}
                                                            {record?.subModule ? (
                                                                <Group gap={6} mt={4} align="center">
                                                                    <ThemeIcon 
                                                                        size={18} 
                                                                        radius="xl" 
                                                                        variant="gradient"
                                                                        gradient={{ from: 'grape.6', to: 'pink.6', deg: 90 }}
                                                                    >
                                                                        <Check size={10} />
                                                                    </ThemeIcon>
                                                                    <Text size="xs" c="grape.8" fw={700}>
                                                                        {record.subModule}
                                                                    </Text>
                                                                </Group>
                                                            ) : (
                                                                // Only show the list for the "New" row to hint at options, or if it's a standard course
                                                                rowItem.type === 'new' && course.subModules && course.subModules.length > 0 && (
                                                                    <List size="xs" type="ordered" mt={4} c="dimmed" spacing={2} style={{ paddingLeft: 0, listStylePosition: 'inside' }}>
                                                                        {course.subModules.map((sm: string, idx: number) => (
                                                                            <List.Item key={idx}>{sm}</List.Item>
                                                                        ))}
                                                                    </List>
                                                                )
                                                            )}
                                                        </Table.Td>
                                                        <Table.Td style={{ border: 'none', verticalAlign: 'middle', whiteSpace: 'nowrap', minWidth: 150 }}>
                                                            {course.categories.map((c: string) => (
                                                                <Badge 
                                                                    key={c} 
                                                                    size="sm" 
                                                                    variant="gradient"
                                                                    gradient={c === 'mandatory' 
                                                                        ? { from: 'red.6', to: 'pink.6', deg: 90 }
                                                                        : { from: 'blue.6', to: 'cyan.6', deg: 90 }
                                                                    }
                                                                    mr={4}
                                                                    radius="md"
                                                                    fw={700}
                                                                    style={{ textTransform: 'capitalize', overflow: 'visible', maxWidth: 'none', width: 'max-content' }}
                                                                    styles={{ label: { overflow: 'visible', textOverflow: 'clip' } }}
                                                                >
                                                                    {c}
                                                                </Badge>
                                                            ))}
                                                        </Table.Td>
                                                        {/* UPDATED ENROLLMENT DATE CELL */}
                                                        <Table.Td style={{ border: 'none', verticalAlign: 'middle' }}>
                                                            <DateEditableCell
                                                                isAdmin={canManage}
                                                                date={record?.enrollmentDate || record?.createdAt || null}
                                                                onSave={(newDate) => handleEnrollmentSave(course.title, newDate, course.subModules || [])}
                                                            />
                                                        </Table.Td>
                                                        <Table.Td style={{ border: 'none', verticalAlign: 'middle' }}>
                                                            {/* Only allow setting completion if the record exists */}
                                                            {rowItem.type === 'existing' && (
                                                                <DateEditableCell
                                                                    isAdmin={canManage}
                                                                    date={record?.completedAt || null}
                                                                    onSave={async (newDate) => {
                                                                        const token = localStorage.getItem('token');
                                                                        const userId = profile.user?.id || profile.id;
                                                                        // For existing records, update by calling endpoint with enough info to identify it
                                                                        await axios.patch(`/api/v1/training/staff/${userId}/record`, {
                                                                            courseName: course.title,
                                                                            completedAt: newDate,
                                                                            subModule: record?.subModule // Include subModule to identify correct record
                                                                        }, { headers: { Authorization: `Bearer ${token}` } });

                                                                        const trainingRes = await axios.get(`/api/v1/training/staff/${userId}`, {
                                                                            headers: { Authorization: `Bearer ${token}` }
                                                                        });
                                                                        setTrainingRecords(trainingRes.data);
                                                                        notifications.show({ title: 'Updated', message: 'Completion date updated', color: '#267FBA' });
                                                                    }}
                                                                />
                                                            )}
                                                        </Table.Td>
                                                        <Table.Td style={{ border: 'none', verticalAlign: 'middle', whiteSpace: 'nowrap', minWidth: 180 }}>
                                                            {isCompleted ? (
                                                                <Badge 
                                                                    variant="gradient"
                                                                    gradient={{ from: 'green.6', to: 'teal.6', deg: 90 }}
                                                                    size="lg" 
                                                                    px="md"
                                                                    radius="md"
                                                                    fw={700}
                                                                    leftSection={<Check size={14} />}
                                                                    style={{ overflow: 'visible', maxWidth: 'none', width: 'max-content' }}
                                                                    styles={{ label: { overflow: 'visible', textOverflow: 'clip' } }}
                                                                >
                                                                    Completed
                                                                </Badge>
                                                            ) : (
                                                                <Badge 
                                                                    variant="gradient"
                                                                    gradient={{ from: 'orange.6', to: 'yellow.6', deg: 90 }}
                                                                    size="lg" 
                                                                    px="md"
                                                                    radius="md"
                                                                    fw={700}
                                                                    leftSection={<Clock size={14} />}
                                                                    style={{ overflow: 'visible', maxWidth: 'none', width: 'max-content' }}
                                                                    styles={{ label: { overflow: 'visible', textOverflow: 'clip' } }}
                                                                >
                                                                    Pending
                                                                </Badge>
                                                            )}
                                                        </Table.Td>
                                                        <Table.Td style={{ border: 'none', verticalAlign: 'middle', whiteSpace: 'nowrap', minWidth: 180 }}>
                                                            <Badge 
                                                                variant="light" 
                                                                color="brandBlue"
                                                                size="md"
                                                                radius="md"
                                                                fw={600}
                                                                style={{ overflow: 'visible', maxWidth: 'none', width: 'max-content' }}
                                                                styles={{ label: { overflow: 'visible', textOverflow: 'clip' } }}
                                                            >
                                                                {course.month === 0 ? 'Specialist/Other' : `Month ${course.month}`}
                                                            </Badge>
                                                        </Table.Td>
                                                        {canManage && (
                                                            <Table.Td style={{ border: 'none', verticalAlign: 'middle' }}>
                                                                {/* Show delete only for existing records */}
                                                                {rowItem.type === 'existing' && record && (
                                                                    <ActionIcon
                                                                        color="red"
                                                                        variant="filled"
                                                                        size="md"
                                                                        radius="md"
                                                                        onClick={() => {
                                                                            openConfirmation(
                                                                                'Delete Enrolment',
                                                                                'Are you sure you want to unenrol this staff member? This action cannot be undone.',
                                                                                () => handleDeleteRecord(record.id),
                                                                                'Delete',
                                                                                'red'
                                                                            );
                                                                        }}
                                                                        style={{
                                                                            background: 'linear-gradient(135deg, #C62828 0%, #E53935 100%)',
                                                                            boxShadow: '0 2px 8px rgba(198, 40, 40, 0.3)'
                                                                        }}
                                                                    >
                                                                        <Trash size={16} />
                                                                    </ActionIcon>
                                                                )}
                                                            </Table.Td>
                                                        )}
                                                    </Table.Tr>
                                                );
                                            });
                                        })}
                                </Table.Tbody>
                            </Table>
                                </Table.ScrollContainer>
                            </Paper>
                        </Box>
                    </Tabs.Panel>

                    {canViewInHouseTraining && (
                    <Tabs.Panel value="inhouse-training">
                        <InHouseTrainingTab profile={profile} canEdit={canEditInHouseTraining} />
                    </Tabs.Panel>
                    )}

                    <Tabs.Panel value="certificates">
                        <Paper p="xl" radius="24px" shadow="xs" bg="white">
                            <Group justify="space-between" mb="xl" wrap="wrap">
                                <Box>
                                    <Title order={4} size={20} fw={800} c="dark.4">Certificates</Title>
                                    <Text size="sm" c="dimmed">Your verified academic and professional certificates.</Text>
                                </Box>
                                {(() => {
                                    const verifiedCount = certificates.filter((c) => c.status === 'Completed').length;
                                    // Pending = courses/records without a Completed certificate (admin), or Pending cert rows (staff).
                                    let pendingCount = certificates.filter((c) => c.status === 'Pending').length;
                                    if (isAdmin) {
                                        const mandatoryPending = allCourses.filter((c) => {
                                            if (!(c.categories.includes('mandatory') || c.categories.includes('additional') || c.categories.includes('specialist'))) {
                                                return false;
                                            }
                                            const cert = certificates.find((x) => x.courseName === c.title);
                                            return cert?.status !== 'Completed';
                                        }).length;
                                        const otherTitles = allCourses.filter((c) => c.categories.includes('other')).map((c) => c.title);
                                        const otherPending = trainingRecords.filter((r) => {
                                            if (!otherTitles.includes(r.courseName)) return false;
                                            const targetName = r.subModule || r.courseName;
                                            const cert = certificates.find(
                                                (x) =>
                                                    x.courseName === targetName ||
                                                    (x.courseName === r.courseName && x.subModule === r.subModule),
                                            );
                                            return cert?.status !== 'Completed';
                                        }).length;
                                        pendingCount = mandatoryPending + otherPending;
                                    }
                                    return (
                                        <Group gap="xs">
                                            <Button
                                                size="sm"
                                                radius="xl"
                                                variant={certificateFilter === 'verified' ? 'filled' : 'light'}
                                                color="teal"
                                                leftSection={<Check size={14} />}
                                                onClick={() => setCertificateFilter('verified')}
                                            >
                                                Verified ({verifiedCount})
                                            </Button>
                                            <Button
                                                size="sm"
                                                radius="xl"
                                                variant={certificateFilter === 'pending' ? 'filled' : 'light'}
                                                color="orange"
                                                onClick={() => setCertificateFilter('pending')}
                                            >
                                                Pending ({pendingCount})
                                            </Button>
                                        </Group>
                                    );
                                })()}
                            </Group>

                            {/* STAFF VIEW: Flat list filtered by Verified / Pending */}
                            {!isAdmin && (
                                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
                                    {certificates
                                        .filter((c) =>
                                            certificateFilter === 'verified'
                                                ? c.status === 'Completed'
                                                : c.status === 'Pending',
                                        )
                                        .map((cert, index) => {
                                        const cardGradients = [
                                            'linear-gradient(145deg, #139639 0%, #0e7a2d 100%)', // Blue
                                            'linear-gradient(145deg, #267FBA 0%, #267FBA 100%)'  // Green
                                        ];
                                        const bgIdx = index % cardGradients.length;
                                        const bg = cardGradients[bgIdx];
                                        const shadow = bgIdx === 0 ? 'rgba(19, 150, 57, 0.3)' 
                                            : 'rgba(38, 127, 186, 0.3)';
                                        const isVerified = cert.status === 'Completed';

                                        return (
                                            <Paper
                                                key={cert.id}
                                                p={0}
                                                radius="24"
                                                withBorder={false}
                                                style={{
                                                    overflow: 'hidden',
                                                    transition: 'all 0.2s ease',
                                                    background: bg,
                                                    boxShadow: `0 10px 40px ${shadow}`,
                                                    position: 'relative'
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.transform = 'translateY(-6px)';
                                                    e.currentTarget.style.boxShadow = `0 20px 50px ${shadow}`;
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                    e.currentTarget.style.boxShadow = `0 10px 40px ${shadow}`;
                                                }}
                                            >
                                                {/* Decorative Circles */}
                                                <Box style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />
                                                <Box style={{ position: 'absolute', bottom: -40, left: -20, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.05)', pointerEvents: 'none' }} />

                                                <Box p="sm" style={{ position: 'relative', zIndex: 1 }}>
                                                    <Group justify="space-between" align="flex-start" mb="xs">
                                                        <ThemeIcon
                                                            variant="filled"
                                                            size={40}
                                                            radius="md"
                                                            style={{
                                                                background: 'rgba(0, 0, 0, 0.25)',
                                                                backdropFilter: 'blur(4px)',
                                                                border: '1px solid rgba(255, 255, 255, 0.25)',
                                                                boxShadow: 'inset 0 4px 12px rgba(0,0,0,0.1), 0 8px 24px rgba(0,0,0,0.15)',
                                                            }}
                                                        >
                                                            <FileCheck size={18} color="white" />
                                                        </ThemeIcon>
                                                        <Badge 
                                                            variant="gradient"
                                                            gradient={isVerified ? { from: 'green.6', to: 'teal.6', deg: 90 } : { from: 'orange.6', to: 'yellow.6', deg: 90 }}
                                                            size="sm"
                                                            radius="md"
                                                            fw={700}
                                                            leftSection={isVerified ? <Check size={12} /> : undefined}
                                                        >
                                                            {isVerified ? 'Verified' : 'Pending'}
                                                        </Badge>
                                                    </Group>

                                                    <Text size="sm" fw={800} c="white" mb={4} lineClamp={2}>
                                                        {cert.courseName}
                                                    </Text>
                                                    <Text size="xs" c="white" opacity={0.7} mb="xs">
                                                        {cert.provider}
                                                    </Text>

                                                    <Box
                                                        p="xs"
                                                        bg="rgba(0,0,0,0.1)"
                                                        style={{ borderTop: '1px solid rgba(255,255,255,0.1)', borderRadius: '0 0 12px 12px' }}
                                                    >
                                                        <Button 
                                                            variant="filled"
                                                            size="xs"
                                                            fullWidth
                                                            style={{
                                                                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                                                                border: '1px solid rgba(255, 255, 255, 0.3)',
                                                                color: 'white',
                                                                fontWeight: 700,
                                                                backdropFilter: 'blur(4px)',
                                                                padding: '4px 8px',
                                                                height: '28px',
                                                                fontSize: '11px'
                                                            }}
                                                            leftSection={<Eye size={12} />} 
                                                            onClick={() => handleCertificateAction(cert.id, cert.courseName, 'view')}
                                                        >
                                                            View Certificate
                                                        </Button>
                                                    </Box>
                                                </Box>
                                            </Paper>
                                        );
                                    })}
                                    {certificates.filter((c) =>
                                        certificateFilter === 'verified'
                                            ? c.status === 'Completed'
                                            : c.status === 'Pending',
                                    ).length === 0 && (
                                        <Text c="dimmed" ta="center" fs="italic" style={{ gridColumn: '1 / -1' }}>
                                            {certificateFilter === 'verified'
                                                ? 'No completed certificates found.'
                                                : 'No pending certificates found.'}
                                        </Text>
                                    )}
                                </SimpleGrid>
                            )}

                            {/* ADMIN VIEW: Grouped Sections */}
                            {isAdmin && (
                                <Stack gap="xl">
                                    {/* 1. MANDATORY & ADDITIONAL SECTION (Grouped by Month 1-12) */}
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(month => {
                                        // UPDATED: Include BOTH Mandatory AND Additional categories
                                        const monthCourses = allCourses.filter(c =>
                                            (c.categories.includes('mandatory') || c.categories.includes('additional')) &&
                                            c.month === month
                                        ).filter((courseItem: any) => {
                                            const certificate = certificates.find(c => c.courseName === courseItem.title);
                                            const isCompleted = certificate?.status === 'Completed';
                                            return certificateFilter === 'verified' ? isCompleted : !isCompleted;
                                        });

                                        if (monthCourses.length === 0) return null;

                                        return (
                                            <Box key={`mandatory-${month}`}>
                                                <Divider
                                                    label={<Text fw={700} c="brandBlue.6" size="sm">Due within {month} month{month === 1 ? '' : 's'} of joining</Text>}
                                                    labelPosition="left"
                                                    mb="md"
                                                />
                                                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                                                    {monthCourses.map((courseItem: any) => {
                                                        const certificate = certificates.find(c => c.courseName === courseItem.title);
                                                        const isCompleted = certificate?.status === 'Completed';

                                                        return (
                                                            <CertificateCard
                                                                key={courseItem.id}
                                                                title={courseItem.title}
                                                                provider={courseItem.provider}
                                                                isCompleted={isCompleted}
                                                                onView={() => handleCertificateAction(certificate?.id, courseItem.title, 'view')}
                                                                onDownload={() => handleCertificateAction(certificate?.id, courseItem.title, 'download')}
                                                                onComplete={() => openConfirmation('Confirm Completion', `Mark '${courseItem.title}' as complete?`, () => handleMarkComplete({ ...courseItem, course: courseItem.title }, certificate))}
                                                                onIncomplete={() => openConfirmation('Revert Status', `Mark '${courseItem.title}' as incomplete?`, () => handleMarkIncomplete(certificate?.id))}
                                                                isAdmin={isAdmin}
                                                            />
                                                        );
                                                    })}
                                                </SimpleGrid>
                                            </Box>
                                        );
                                    })}

                                    {/* 2. SPECIALIST SECTION */}
                                    {(() => {
                                        const specialistCourses = allCourses.filter(c => c.categories.includes('specialist')).filter((courseItem: any) => {
                                            const certificate = certificates.find(c => c.courseName === courseItem.title);
                                            const isCompleted = certificate?.status === 'Completed';
                                            return certificateFilter === 'verified' ? isCompleted : !isCompleted;
                                        });
                                        if (specialistCourses.length === 0) return null;
                                        return (
                                            <Box>
                                                <Divider label={<Text fw={700} c="orange.7" size="sm" tt="uppercase">SPECIALIST COURSES</Text>} labelPosition="left" mb="md" />
                                                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                                                    {specialistCourses.map((courseItem: any) => {
                                                        const certificate = certificates.find(c => c.courseName === courseItem.title);
                                                        const isCompleted = certificate?.status === 'Completed';
                                                        return (
                                                            <CertificateCard
                                                                key={courseItem.id}
                                                                title={courseItem.title}
                                                                provider={courseItem.provider}
                                                                isCompleted={isCompleted}
                                                                onView={() => handleCertificateAction(certificate?.id, courseItem.title, 'view')}
                                                                onDownload={() => handleCertificateAction(certificate?.id, courseItem.title, 'download')}
                                                                onComplete={() => openConfirmation('Confirm Completion', `Mark '${courseItem.title}' as complete?`, () => handleMarkComplete({ ...courseItem, course: courseItem.title }, certificate))}
                                                                onIncomplete={() => openConfirmation('Revert Status', `Mark '${courseItem.title}' as incomplete?`, () => handleMarkIncomplete(certificate?.id))}
                                                                isAdmin={isAdmin}
                                                            />
                                                        );
                                                    })}
                                                </SimpleGrid>
                                            </Box>
                                        );
                                    })()}

                                    {/* 3. OTHER SECTION (Iterating Training Records for Sub-modules) */}
                                    {(() => {
                                        const otherCourseTitles = allCourses.filter(c => c.categories.includes('other')).map(c => c.title);
                                        // Get records that belong to 'Other' courses
                                        const otherRecords = trainingRecords.filter(r => otherCourseTitles.includes(r.courseName)).filter((record: any) => {
                                            const targetName = record.subModule || record.courseName;
                                            const certificate = certificates.find(c =>
                                                (c.courseName === targetName) ||
                                                (c.courseName === record.courseName && c.subModule === record.subModule)
                                            );
                                            const isCompleted = certificate?.status === 'Completed';
                                            return certificateFilter === 'verified' ? isCompleted : !isCompleted;
                                        });

                                        if (otherRecords.length > 0) {
                                            return (
                                                <Box>
                                                    <Divider label={<Text fw={700} c="grape.7" size="sm" tt="uppercase">OTHER / AD-HOC COURSES</Text>} labelPosition="left" mb="md" />
                                                    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                                                        {otherRecords.map((record: any) => {
                                                            // For 'Other' courses, we want the certificate to be named after the sub-module if present.
                                                            // We check if a certificate exists for either the sub-module name OR the parent course name + subModule match
                                                            const targetName = record.subModule || record.courseName;
                                                            const certificate = certificates.find(c =>
                                                                (c.courseName === targetName) ||
                                                                (c.courseName === record.courseName && c.subModule === record.subModule)
                                                            );
                                                            const isCompleted = certificate?.status === 'Completed';

                                                            return (
                                                                <CertificateCard
                                                                    key={record.id}
                                                                    title={targetName} // Display Sub-Module as Main Title
                                                                    subtitle={record.courseName !== targetName ? record.courseName : ''}
                                                                    provider="Internal/External"
                                                                    isCompleted={isCompleted}
                                                                    onView={() => handleCertificateAction(certificate?.id, targetName, 'view')}
                                                                    onDownload={() => handleCertificateAction(certificate?.id, targetName, 'download')}
                                                                    // Pass subModule explicitly here
                                                                    onComplete={() => openConfirmation('Confirm Completion', `Mark '${targetName}' as complete?`, () => handleMarkComplete({ title: record.courseName, provider: 'Internal', month: 0 }, certificate, record.subModule))}
                                                                    onIncomplete={() => openConfirmation('Revert Status', `Mark '${targetName}' as incomplete?`, () => handleMarkIncomplete(certificate?.id))}
                                                                    isAdmin={isAdmin}
                                                                    canMutateCerts={canManage}
                                                                />
                                                            );
                                                        })}
                                                    </SimpleGrid>
                                                </Box>
                                            );
                                        }
                                        return null;
                                    })()}
                                    {certificateFilter === 'verified' &&
                                        certificates.filter((c) => c.status === 'Completed').length === 0 && (
                                            <Text c="dimmed" ta="center" fs="italic">No verified certificates found.</Text>
                                        )}
                                </Stack>
                            )}
                        </Paper>
                    </Tabs.Panel>

                    <Tabs.Panel value="work-performance">
                        <Paper p="xl" radius="24px" shadow="xs">
                            <Group justify="space-between" mb="xl">
                                <Box>
                                    <Title order={4} size={20} fw={800}>Work and Performance</Title>
                                    <Text size="sm" c="dimmed">Manage reviews, supervision, and appraisals.</Text>
                            </Box>
                            </Group>

                            <Stack gap="xl">
                                <Tabs variant="pills" radius="xl" defaultValue="review" keepMounted={false} styles={{
                                    tab: {
                                        transition: 'all 0.3s ease',
                                        fontWeight: 800,
                                        padding: '12px 24px',
                                    },
                                    list: {
                                        backgroundColor: 'white',
                                        padding: '10px',
                                        borderRadius: '40px',
                                        border: '1px solid rgba(0,0,0,0.05)',
                                        display: 'inline-flex',
                                        gap: '8px'
                                    }
                                }}>
                                    <Tabs.List mb="xl">
                                        <Tabs.Tab value="review" leftSection={<FileText size={16} />} color="brandBlue.6">Review</Tabs.Tab>
                                        <Tabs.Tab value="appraisal" leftSection={<ClipboardList size={16} />} color="brandBlue.6">Appraisal</Tabs.Tab>
                                        <Tabs.Tab value="supervision" leftSection={<Users size={16} />} color="brandBlue.6">Supervision</Tabs.Tab>
                                    </Tabs.List>

                                    {/* Review Tab */}
                                    <Tabs.Panel value="review">
                                        {isAdmin && (
                                            <Group mb="lg">
                                                <Calendar size={20} color="gray" />
                                                <Select
                                                    placeholder="Select Review Type"
                                                    data={[
                                                        { value: '2nd Month', label: '2nd Month Review' },
                                                        { value: '3rd Month', label: '3rd Month Review' },
                                                        { value: '4th Month', label: '4th Month Review' },
                                                        { value: '6 Month', label: '6 Month Review' },
                                                        { value: '8 Month', label: '8 Month Review' },
                                                        { value: '9 Month', label: '9 Month Review' },
                                                        { value: '10 Month', label: '10 Month Review' },
                                                        { value: 'General Employment Progress Review', label: 'General Employment Progress Review' }
                                                    ]}
                                                    onChange={(value) => {
                                                        if (value) {
                                                            setReviewFormType('review');
                                                            setReviewFormSubType(value);
                                                            // Full reset — clear all fields for a fresh new form
                                                            setReviewFormData({
                                                                staffName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                startDate: profile?.startDate || '',
                                                                dateOfReview: new Date().toISOString().split('T')[0],
                                                                documentationComments: '',
                                                                jobPerformanceGrade: '',
                                                                jobPerformanceReason: '',
                                                                trainingDevelopmentGrade: '',
                                                                trainingDevelopmentReason: '',
                                                                communicationSkillsGrade: '',
                                                                communicationSkillsReason: '',
                                                                attendancePunctualityGrade: '',
                                                                attendancePunctualityReason: '',
                                                                reviewerCommentOverallWork: '',
                                                                reviewerCommentProgressTraining: '',
                                                                reviewerCommentTeamWorking: '',
                                                                reviewerCommentAttendance: '',
                                                                recommendedForReview: '',
                                                                reviewReasons: '',
                                                                careStaffSignature: '',
                                                                careStaffDate: '',
                                                                reviewerSignature: '',
                                                                reviewerDate: '',
                                                                superviseeName: '',
                                                                supervisorName: '',
                                                                supervisionDate: '',
                                                                supervisionFrequency: '',
                                                                agreedActionsLastReview: '',
                                                                roleExperience: '',
                                                                newSkillsUsed: '',
                                                                challengesFaced: '',
                                                                trainingImplementation: '',
                                                                personalDevelopment: '',
                                                                goalsBeforeNextSupervision: '',
                                                                supervisorFeedback: '',
                                                                otherDiscussionAreas: '',
                                                                agreedActions: '',
                                                                superviseeSignature: '',
                                                                superviseeSignatureDate: '',
                                                                supervisorSignature: '',
                                                                supervisorSignatureDate: '',
                                                                biggestAchievement: '',
                                                                organisationValues: '',
                                                                remainingChallenges: '',
                                                                learningAndDevelopment: '',
                                                                familiesGrade: '',
                                                                familiesComment: '',
                                                                timekeepingGrade: '',
                                                                timekeepingComment: '',
                                                                extra3Grade: '', extra3Comment: '',
                                                                extra4Grade: '', extra4Comment: ''
                                                            });
                                                            setEditingReviewFormId(null); // Reset to null for new form
                                                            setIsViewMode(false);
                                                            setReviewFormModal(true);
                                                        }
                                                    }}
                                                    w={300}
                                                />
                                            </Group>
                                        )}
                                        <ReviewFormCards 
                                            forms={reviewForms.filter(f => f.formType === 'review')}
                                            onEdit={handleReviewFormEdit}
                                            onDelete={handleReviewFormDelete}
                                            onDownload={handleReviewFormDownload}
                                            onView={handleReviewFormView}
                                            onDocumentView={openReviewDocument}
                                            isAdmin={isAdmin}
                                            canDelete={canManage}
                                        />
                                    </Tabs.Panel>

                                    {/* Appraisal Tab */}
                                    <Tabs.Panel value="appraisal">
                                        {isAdmin && (
                                            <Group mb="lg">
                                                <Calendar size={20} color="gray" />
                                                <Select
                                                    placeholder="Select Appraisal Type"
                                                    data={[
                                                        { value: '1st Year Appraisal', label: 'Annual Appraisal Performance Form 1' },
                                                        { value: 'Second Year Appraisal', label: 'Annual Appraisal Performance Form 2' },
                                                        { value: 'Appraisal Form 3', label: 'Annual Appraisal Performance Form 3 - Objectives' },
                                                        { value: 'Appraisal Form 3 Self Review', label: 'Annual Appraisal Performance Form 3 - Self Review' },
                                                        { value: 'Appraisal Form 4', label: 'Annual Appraisal Performance Form 4 - Objectives' },
                                                        { value: 'Appraisal Form 4 Self Review', label: 'Annual Appraisal Performance Form 4 - Self Review' }
                                                    ]}
                                                    onChange={(value) => {
                                                        if (value) {
                                                            if (value === 'Appraisal Form 3 Self Review' || value === 'Appraisal Form 4 Self Review') {
                                                                setReviewFormSubType(value);
                                                                setEditingAppraisalFormId(null);
                                                                setSelfReviewData({
                                                                    ...emptySelfReview(),
                                                                    staffName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                    jobTitle: profile?.jobTitle || '',
                                                                    date: new Date().toISOString().split('T')[0],
                                                                });
                                                                setIsViewMode(false);
                                                                setSelfReviewModal(true);
                                                            } else if (value === 'Appraisal Form 3' || value === 'Appraisal Form 4') {
                                                                setReviewFormSubType(value);
                                                                setEditingAppraisalFormId(null);
                                                                setForm3Data({
                                                                    ...emptyForm3(),
                                                                    staffName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                    jobTitle: profile?.jobTitle || '',
                                                                    date: new Date().toISOString().split('T')[0],
                                                                });
                                                                setIsViewMode(false);
                                                                setForm3Modal(true);
                                                            } else if (value === '1st Year Appraisal' || value === 'Second Year Appraisal') {
                                                                // Open 1st Year Appraisal form (same form for both)
                                                                setReviewFormSubType(value); // Set the subtype for modal title
                                                                setEditingAppraisalFormId(null); // Reset editing state for new form
                                                                setFirstYearAppraisalData({
                                                                    appraiseeName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                    appraiseeJobTitle: profile?.jobTitle || '',
                                                                    appraisalDate: new Date().toISOString().split('T')[0],
                                                                    keyResponsibilities: '', partsDoneWell: '', difficulties: '',
                                                                    supportFromManager: '', trainingNeeded: '', complianceResponsibilities: '',
                                                                    relationshipWithManagers: '', relationshipWithCoworkers: '',
                                                                    reviewerComments1: '', reviewerComments2: '', reviewerComments3: '',
                                                                    careerGoals2Years: '', careerGoals5Years: '', otherPoints: '', supportNeeded: '',
                                                                    capabilityScores: {}, newRoleRequirements: value === '1st Year Appraisal' || value === 'Second Year Appraisal' ? 'Field Supervisor' : '', newRoleCapabilities: {},
                                                                    objectives: [{ objective: '', measure: '', score: '' }],
                                                                    appraiserName: 'Dalia Elsadany',
                                                                    appraiserJobTitle: '',
                                                                    appraiserDate: new Date().toISOString().split('T')[0],
                                                                    lengthInPosition: '',
                                                                    currentBusinessNeeds: value === '1st Year Appraisal' || value === 'Second Year Appraisal' ? 'Health and Safety Compliance\nClient Independence and Goal Achievement\nCommunity Engagement\nImprovement in the work Environment\nClient Referrals\nTechnology Adoption and Client Satisfaction\nCare Quality Metrics\nExcellent Care Services\nPrioritise Needs\nOn-time Emergency Response\nCultural Competence' : '',
                                                                    gatheredInformation: value === '1st Year Appraisal' || value === 'Second Year Appraisal' ? 'Performance Metrics\nSelf-Assessment\nFeedback\nTraining and Development\nCustomer/Client Feedback\nAttendance and Punctuality\nEmployee’s Input\nOverall Performance Summary\nFuture Development Plan\nEstablish Goals\nProgress Evaluation' : '',
                                                                    currentPerformanceStrengths: '',
                                                                    appraiserObjectives: [{ objective: '', measure: '', score: '', comment: '' }],
                                                                    appraiserCapabilityScores: {}, appraiserNewRoleCapabilities: {},
                                                                    improvementDetails: '', developmentTraining: '',
                                                                    training1: '', training1How: '', training2: '', training2How: '', training3: '', training3How: '',
                                                                    jobDescriptionChanges: value === '1st Year Appraisal' || value === 'Second Year Appraisal' ? 'No changes are required at this stage.' : '', interviewNotes: '',
                                                                    appraiseeComments: '', appraiseeSignature: '', appraiserSignature: '',
                                                                    signatureDate: new Date().toISOString().split('T')[0],
                                                                    actionPlanName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                    actionPlanItems: value === '1st Year Appraisal' || value === 'Second Year Appraisal' ? [
                                                                        { keyArea: 'Training on', actionPlan: 'Lets Care All Care- Coordinator/ HR Team by registering Appraisee with Inspire London College (ILC)', targetDate: '' },
                                                                        { keyArea: 'Training on', actionPlan: 'Lets Care All Care- Coordinator/ HR Team by registering Appraisee with Inspire London College (ILC)', targetDate: '' },
                                                                        { keyArea: 'Training on', actionPlan: 'Lets Care All Care- Coordinator/ HR Team by registering Appraisee with Inspire London College (ILC)', targetDate: '' },
                                                                        { keyArea: 'Striving for personal development', actionPlan: 'By Appraisee', targetDate: 'Next Appraisal' },
                                                                        { keyArea: 'Taking personal responsibility to resolve problems', actionPlan: 'By Appraisee', targetDate: 'Next Appraisal' },
                                                                        { keyArea: 'Understanding the way people really feel', actionPlan: 'By Appraisee', targetDate: 'Next Appraisal' },
                                                                        { keyArea: 'Seeking and picking up responsibility that is waiting to be filled', actionPlan: 'By Appraisee', targetDate: 'Next Appraisal' },
                                                                        { keyArea: 'Team-working', actionPlan: 'By Appraisee', targetDate: 'Next Appraisal' },
                                                                    ] : [{ keyArea: '', actionPlan: '', targetDate: '' }]
                                                                });
                                                                setFirstYearAppraisalModal(true);
                                                            } else {
                                                                // Open regular review form for other appraisals
                                                                setReviewFormType('appraisal');
                                                                setReviewFormSubType(value);
                                                                setReviewFormData({
                                                                    staffName: profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '',
                                                                    startDate: profile?.startDate || '',
                                                                    dateOfReview: new Date().toISOString().split('T')[0],
                                                                    documentationComments: '',
                                                                    jobPerformanceGrade: '', jobPerformanceReason: '',
                                                                    trainingDevelopmentGrade: '', trainingDevelopmentReason: '',
                                                                    communicationSkillsGrade: '', communicationSkillsReason: '',
                                                                    attendancePunctualityGrade: '', attendancePunctualityReason: '',
                                                                    reviewerCommentOverallWork: '', reviewerCommentProgressTraining: '',
                                                                    reviewerCommentTeamWorking: '', reviewerCommentAttendance: '',
                                                                    recommendedForReview: '', reviewReasons: '',
                                                                    careStaffSignature: '', careStaffDate: '',
                                                                    reviewerSignature: '', reviewerDate: '',
                                                                    superviseeName: '', supervisorName: '',
                                                                    supervisionDate: '', supervisionFrequency: '',
                                                                    agreedActionsLastReview: '', roleExperience: '',
                                                                    newSkillsUsed: '', challengesFaced: '',
                                                                    trainingImplementation: '', personalDevelopment: '',
                                                                    goalsBeforeNextSupervision: '', supervisorFeedback: '',
                                                                    otherDiscussionAreas: '', agreedActions: '',
                                                                    superviseeSignature: '', superviseeSignatureDate: '',
                                                                    supervisorSignature: '', supervisorSignatureDate: '',
                                                                    biggestAchievement: '', organisationValues: '',
                                                                    remainingChallenges: '', learningAndDevelopment: '',
                                                                    familiesGrade: '', familiesComment: '',
                                                                    timekeepingGrade: '', timekeepingComment: '',
                                                                    extra3Grade: '', extra3Comment: '',
                                                                    extra4Grade: '', extra4Comment: ''
                                                                });
                                                                setEditingReviewFormId(null);
                                                                setIsViewMode(false);
                                                                setReviewFormModal(true);
                                                            }
                                                        }
                                                    }}
                                                    w={300}
                                                />
                                            </Group>
                                        )}
                                        <ReviewFormCards 
                                            forms={reviewForms.filter(f => f.formType === 'appraisal')}
                                            onEdit={handleReviewFormEdit}
                                            onDelete={handleReviewFormDelete}
                                            onDownload={handleReviewFormDownload}
                                            onView={handleReviewFormView}
                                            onDocumentView={openReviewDocument}
                                            isAdmin={isAdmin}
                                            canDelete={canManage}
                                        />
                                    </Tabs.Panel>

                                    {/* Supervision Tab */}
                                    <Tabs.Panel value="supervision">
                                        {isAdmin && (
                                            <Group mb="lg">
                                                <Calendar size={20} color="gray" />
                                                <Select
                                                    placeholder="Select Supervision Type"
                                                    data={[
                                                        { value: '1st Year 6th Month', label: '1st Year 6th Month Supervision' },
                                                        { value: '2nd Year 6th Month', label: '2nd Year 6th Month Supervision' }
                                                    ]}
                                                    onChange={(value) => {
                                                        if (value) {
                                                            const staffFullName = profile ? `${profile.firstName || ''} ${profile.lastName || ''}`.trim() : '';
                                                            const todayDate = new Date().toISOString().split('T')[0];
                                                            
                                                            setReviewFormType('supervision');
                                                            setReviewFormSubType(value);
                                                            setReviewFormData({
                                                                staffName: staffFullName,
                                                                startDate: profile?.startDate || '',
                                                                dateOfReview: todayDate,
                                                                superviseeName: staffFullName,
                                                                supervisionDate: todayDate,
                                                                documentationComments: '',
                                                                jobPerformanceGrade: '', jobPerformanceReason: '',
                                                                trainingDevelopmentGrade: '', trainingDevelopmentReason: '',
                                                                communicationSkillsGrade: '', communicationSkillsReason: '',
                                                                attendancePunctualityGrade: '', attendancePunctualityReason: '',
                                                                reviewerCommentOverallWork: '', reviewerCommentProgressTraining: '',
                                                                reviewerCommentTeamWorking: '', reviewerCommentAttendance: '',
                                                                recommendedForReview: '', reviewReasons: '',
                                                                careStaffSignature: '', careStaffDate: '',
                                                                reviewerSignature: '', reviewerDate: '',
                                                                supervisorName: '', supervisionFrequency: '',
                                                                agreedActionsLastReview: '', roleExperience: '',
                                                                newSkillsUsed: '', challengesFaced: '',
                                                                trainingImplementation: '', personalDevelopment: '',
                                                                goalsBeforeNextSupervision: '', supervisorFeedback: '',
                                                                otherDiscussionAreas: '', agreedActions: '',
                                                                superviseeSignature: '', superviseeSignatureDate: '',
                                                                supervisorSignature: '', supervisorSignatureDate: '',
                                                                biggestAchievement: '', organisationValues: '',
                                                                remainingChallenges: '', learningAndDevelopment: '',
                                                                familiesGrade: '', familiesComment: '',
                                                                timekeepingGrade: '', timekeepingComment: '',
                                                                extra3Grade: '', extra3Comment: '',
                                                                extra4Grade: '', extra4Comment: ''
                                                            });
                                                            setEditingReviewFormId(null);
                                                            setIsViewMode(false);
                                                            setSupervisionFormModal(true);
                                                        }
                                                    }}
                                                    w={300}
                                                />
                                            </Group>
                                        )}
                                        <ReviewFormCards 
                                            forms={reviewForms.filter(f => f.formType === 'supervision')}
                                            onEdit={handleReviewFormEdit}
                                            onDelete={handleReviewFormDelete}
                                            onDownload={handleReviewFormDownload}
                                            onView={handleReviewFormView}
                                            onDocumentView={openReviewDocument}
                                            isAdmin={isAdmin}
                                            canDelete={canManage}
                                        />
                                    </Tabs.Panel>

                                </Tabs>
                            </Stack>
                        </Paper>
                    </Tabs.Panel>

                    <Tabs.Panel value="monthly-report">
                        <Box 
                            p="xl" 
                            style={{ 
                                background: 'linear-gradient(135deg, #00897B 0%, #00ACC1 100%)',
                                borderRadius: '24px',
                                boxShadow: '0 8px 24px rgba(0, 137, 123, 0.25)',
                                position: 'relative',
                                overflow: 'hidden'
                            }}
                        >
                            <Box style={{ position: 'absolute', top: -50, right: -50, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', pointerEvents: 'none' }} />
                            <Box style={{ position: 'absolute', bottom: -30, left: -30, width: 150, height: 150, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
                            
                            <Stack gap="xl" style={{ position: 'relative', zIndex: 1 }}>
                                <Group gap="md" align="center">
                                    <ThemeIcon 
                                        variant="filled" 
                                        size={56} 
                                        radius="md"
                                        style={{ 
                                            background: 'rgba(255, 255, 255, 0.2)',
                                            backdropFilter: 'blur(10px)',
                                            border: '1px solid rgba(255, 255, 255, 0.3)'
                                        }}
                                    >
                                        <FileText size={28} color="white" />
                                    </ThemeIcon>
                                    <Box>
                                        <Title order={3} size={28} fw={900} c="white" mb={4}>Activity Reports</Title>
                                        <Text size="md" c="rgba(255,255,255,0.9)" fw={500}>{isAdmin ? 'Generate and view comprehensive reports with training, reviews, and appraisals' : 'View comprehensive reports with training, reviews, and appraisals'}</Text>
                                    </Box>
                                </Group>

                                <Tabs defaultValue="monthly" variant="pills" radius="xl" keepMounted={false}>
                                    <Tabs.List mb="xl" style={{ background: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(10px)', padding: '4px' }}>
                                        <Tabs.Tab 
                                            value="monthly" 
                                            leftSection={<Calendar size={16} />}
                                            style={{ 
                                                color: 'white', 
                                                fontWeight: 700,
                                                '&[data-active]': {
                                                    background: 'rgba(255,255,255,0.25)',
                                                    color: 'white'
                                                }
                                            }}
                                        >
                                            Reports
                                        </Tabs.Tab>
                                        <Tabs.Tab 
                                            value="yearly" 
                                            leftSection={<FileText size={16} />}
                                            style={{ 
                                                color: 'white', 
                                                fontWeight: 700,
                                                '&[data-active]': {
                                                    background: 'rgba(255,255,255,0.25)',
                                                    color: 'white'
                                                }
                                            }}
                                        >
                                            Yearly Report
                                        </Tabs.Tab>
                                        <Tabs.Tab 
                                            value="enrollment" 
                                            leftSection={<FileCheck size={16} />}
                                            style={{ 
                                                color: 'white', 
                                                fontWeight: 700,
                                                '&[data-active]': {
                                                    background: 'rgba(255,255,255,0.25)',
                                                    color: 'white'
                                                }
                                            }}
                                        >
                                            Enrolment & Completion
                                        </Tabs.Tab>
                                    </Tabs.List>

                                    <Tabs.Panel value="monthly">
                                        <Paper p="xl" radius="xl" style={{ background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(10px)' }}>
                                            <Stack gap="lg">
                                                <Title order={4} size={20} fw={800} c="dark.8">Monthly Activity Report</Title>
                                                <Group align="flex-end" gap="md" wrap="wrap">
                                                    <Select
                                                        label="Select Month"
                                                        placeholder="Select Month"
                                                        data={[
                                                            { value: '1', label: 'January' },
                                                            { value: '2', label: 'February' },
                                                            { value: '3', label: 'March' },
                                                            { value: '4', label: 'April' },
                                                            { value: '5', label: 'May' },
                                                            { value: '6', label: 'June' },
                                                            { value: '7', label: 'July' },
                                                            { value: '8', label: 'August' },
                                                            { value: '9', label: 'September' },
                                                            { value: '10', label: 'October' },
                                                            { value: '11', label: 'November' },
                                                            { value: '12', label: 'December' },
                                                        ]}
                                                        value={monthlyReportMonth || String(new Date().getMonth() + 1)}
                                                        onChange={(value) => setMonthlyReportMonth(value || String(new Date().getMonth() + 1))}
                                                        style={{ width: 200 }}
                                                        leftSection={<Calendar size={18} />}
                                                    />
                                                    <Select
                                                        label="Select Year"
                                                        placeholder="Select Year"
                                                        data={Array.from({ length: 5 }, (_, i) => {
                                                            const year = new Date().getFullYear() - i;
                                                            return { value: String(year), label: String(year) };
                                                        })}
                                                        value={monthlyReportYear || String(new Date().getFullYear())}
                                                        onChange={(value) => setMonthlyReportYear(value || String(new Date().getFullYear()))}
                                                        style={{ width: 150 }}
                                                    />
                                                    <Group gap="sm">
                                                        {canManage && (
                                                            <Button
                                                                leftSection={<Download size={18} />}
                                                                onClick={handleDownloadMonthlyReport}
                                                                loading={downloadingMonthlyReport}
                                                                variant="filled"
                                                                size="md"
                                                                style={{
                                                                    background: 'linear-gradient(135deg, #00897B 0%, #00ACC1 100%)',
                                                                    color: 'white',
                                                                    fontWeight: 700,
                                                                    boxShadow: '0 4px 12px rgba(0, 137, 123, 0.3)',
                                                                }}
                                                            >
                                                                Download
                                                            </Button>
                                                        )}
                                                    </Group>
                                                </Group>
                                            </Stack>
                                        </Paper>
                                    </Tabs.Panel>

                                    <Tabs.Panel value="yearly">
                                        <Paper p="xl" radius="xl" style={{ background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(10px)' }}>
                                            <Stack gap="lg">
                                                <Title order={4} size={20} fw={800} c="dark.8">Yearly Activity Report</Title>
                                                <Group align="flex-end" gap="md" wrap="wrap">
                                                    <Select
                                                        label="Select Year"
                                                        placeholder="Select Year"
                                                        data={Array.from({ length: 5 }, (_, i) => {
                                                            const year = new Date().getFullYear() - i;
                                                            return { value: String(year), label: String(year) };
                                                        })}
                                                        value={yearlyReportYear || String(new Date().getFullYear())}
                                                        onChange={(value) => setYearlyReportYear(value || String(new Date().getFullYear()))}
                                                        style={{ width: 200 }}
                                                        leftSection={<Calendar size={18} />}
                                                    />
                                                    <Group gap="sm">
                                                        {canManage && (
                                                            <Button
                                                                leftSection={<Download size={18} />}
                                                                onClick={handleDownloadYearlyReport}
                                                                loading={downloadingYearlyReport}
                                                                variant="filled"
                                                                size="md"
                                                                style={{
                                                                    background: 'linear-gradient(135deg, #00897B 0%, #00ACC1 100%)',
                                                                    color: 'white',
                                                                    fontWeight: 700,
                                                                    boxShadow: '0 4px 12px rgba(0, 137, 123, 0.3)',
                                                                }}
                                                            >
                                                                Download
                                                            </Button>
                                                        )}
                                                    </Group>
                                                </Group>
                                            </Stack>
                                        </Paper>
                                    </Tabs.Panel>

                                    <Tabs.Panel value="enrollment">
                                        <Paper p="xl" radius="xl" style={{ background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(10px)' }}>
                                            <Stack gap="lg">
                                                <Title order={4} size={20} fw={800} c="dark.8">Enrolment and Completion Report</Title>
                                                <Text size="sm" c="dimmed">
                                                    This report shows all courses in the training plan with their enrolment dates and completion status.
                                                </Text>
                                                <Group align="flex-end" gap="md" wrap="wrap">
                                                    <Group gap="sm">
                                                        {canManage && (
                                                            <Button
                                                                leftSection={<Download size={18} />}
                                                                onClick={handleDownloadEnrollmentReport}
                                                                loading={downloadingEnrollmentReport}
                                                                variant="filled"
                                                                size="md"
                                                                style={{
                                                                    background: 'linear-gradient(135deg, #267FBA 0%, #267FBA 100%)',
                                                                    color: 'white',
                                                                    fontWeight: 700,
                                                                    boxShadow: '0 4px 12px rgba(38, 127, 186, 0.3)',
                                                                }}
                                                            >
                                                                Download Report
                                                            </Button>
                                                        )}
                                                    </Group>
                                                </Group>
                                            </Stack>
                                        </Paper>
                                    </Tabs.Panel>
                                </Tabs>
                            </Stack>
                        </Box>
                    </Tabs.Panel>
                </Tabs>
            </Container>

            {/* Sub-Module Selection Modal */}
            <Modal
                opened={subModuleModalOpen}
                onClose={() => setSubModuleModalOpen(false)}
                title={<Title order={4}>Select Sub-Module</Title>}
                centered
                radius="md"
            >
                <Text size="sm" mb="md">
                    Please select the specific module or topic for <b>{pendingEnrollment?.courseName}</b>:
                </Text>
                <Select
                    label="Sub-Module"
                    placeholder="Select a module"
                    data={pendingEnrollment?.subModules || []}
                    value={selectedSubModule}
                    onChange={setSelectedSubModule}
                    mb="xl"
                />
                <Group justify="flex-end">
                    <Button variant="default" onClick={() => setSubModuleModalOpen(false)}>Cancel</Button>
                    <Button
                        color="brandBlue"
                        loading={enrollmentLoading}
                        disabled={!selectedSubModule}
                        onClick={confirmSubModuleEnrollment}
                    >
                        Save Enrolment
                    </Button>
                </Group>
            </Modal>

            {/* Secure Certificate Viewer Modal */}
            <Modal
                opened={showCertModal}
                onClose={() => {
                    if (viewingCert?.url?.startsWith('blob:')) {
                        window.URL.revokeObjectURL(viewingCert.url);
                    }
                    setShowCertModal(false);
                    setViewingCert(null);
                }}
                title={
                    <Group>
                        <ShieldCheck size={20} color="#267FBA" />
                        <Text fw={700} c="dark.4">Secure Certificate Viewer</Text>
                    </Group>
                }
                size="xl"
                radius="md"
                padding={0}
                styles={{
                    header: { backgroundColor: '#f8f9fa', borderBottom: '1px solid #eee' },
                    body: { height: '80vh', overflow: 'hidden', position: 'relative', backgroundColor: '#525659' }
                }}
                onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'p')) {
                        e.preventDefault();
                    }
                }}
            >
                <LoadingOverlay visible={certLoading} overlayProps={{ blur: 2 }} />
                {viewingCert && (
                    <Box
                        w="100%"
                        h="100%"
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ userSelect: 'none', position: 'relative' }}
                    >
                        {isSecureVisible ? (
                            <iframe
                                src={viewingCert.url}
                                width="100%"
                                height="100%"
                                style={{ border: 'none', display: 'block' }}
                                title="Certificate"
                            />
                        ) : (
                            <Center h="100%" bg="black">
                                <Stack align="center">
                                    <AlertTriangle size={64} color="red" />
                                    <Text c="white" fw={800} size="xl">Security Violation Detected</Text>
                                    <Text c="dimmed">Screenshots and Screen Recording are disabled.</Text>
                                </Stack>
                            </Center>
                        )}

                        <Box
                            style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                bottom: 0,
                                zIndex: 50,
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'center',
                                alignItems: 'center',
                                pointerEvents: 'auto',
                                overflow: 'hidden',
                                background: 'transparent'
                            }}
                            onContextMenu={(e) => e.preventDefault()}
                        >
                            {isSecureVisible && (
                                <Box style={{ opacity: 0.1, textAlign: 'center' }}>
                                    <Text fz={40} fw={900} c="gray" style={{ transform: 'rotate(-45deg)', whiteSpace: 'nowrap', mb: 100 }}>
                                        CONFIDENTIAL - PREVIEW ONLY
                                    </Text>
                                    <Text fz={30} fw={700} c="gray" style={{ transform: 'rotate(-45deg)' }}>
                                        Staff: {staffName} | ID: {profile?.lcaNumber || profile?.ilccsNumber || 'N/A'}
                                    </Text>
                                    <Text fz={20} fw={500} c="gray" style={{ transform: 'rotate(-45deg)', mt: 100 }}>
                                        {formatDateTime(new Date())}
                                    </Text>
                                </Box>
                            )}
                        </Box>
                    </Box>
                )}
            </Modal>

            {/* Confirmation Modal */}
            <Modal
                opened={confirmModal.opened}
                onClose={() => setConfirmModal((prev) => ({ ...prev, opened: false }))}
                title={<Title order={4}>{confirmModal.title}</Title>}
                centered
                radius="md"
            >
                <Text size="sm" mb="lg">{confirmModal.message}</Text>
                <Group justify="flex-end">
                    <Button variant="default" onClick={() => setConfirmModal((prev) => ({ ...prev, opened: false }))}>
                        Cancel
                    </Button>
                    <Button
                        color={confirmModal.color || 'brandBlue'}
                        onClick={() => {
                            confirmModal.onConfirm();
                            setConfirmModal((prev) => ({ ...prev, opened: false }));
                        }}
                    >
                        {confirmModal.confirmLabel || 'Confirm'}
                    </Button>
                </Group>
            </Modal>

            {/* Reference Form Modal */}
            <Modal
                opened={professionalRefModal}
                onClose={() => setProfessionalRefModal(false)}
                title={
                    <Group>
                        <Briefcase size={20} />
                        <Title order={4}>Reference Form</Title>
                    </Group>
                }
                centered
                size="lg"
                radius="md"
            >
                <Stack gap="md">
                    <TextInput
                        label="Referee's Name"
                        placeholder="Enter referee's full name"
                        value={referenceFormData.name}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, name: e.target.value })}
                        required
                        leftSection={<User size={16} />}
                    />
                    <TextInput
                        label="Position/Job Title"
                        placeholder="e.g., Manager, Director"
                        value={referenceFormData.position}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, position: e.target.value })}
                        required
                        leftSection={<Briefcase size={16} />}
                    />
                    <TextInput
                        label="Company/Organisation"
                        placeholder="Company name"
                        value={referenceFormData.company}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, company: e.target.value })}
                        required
                    />
                    <TextInput
                        label="Referee's Email"
                        placeholder="referee@example.com"
                        type="email"
                        value={referenceFormData.email}
                        onChange={(e) => {
                            setReferenceFormData({ ...referenceFormData, email: e.target.value });
                            setRefCompanyEmailConfirmed(false);
                        }}
                        required
                        leftSection={<Mail size={16} />}
                    />
                    <CompanyEmailConfirm
                        email={referenceFormData.email}
                        checked={refCompanyEmailConfirmed}
                        onChange={setRefCompanyEmailConfirmed}
                    />
                    <TextInput
                        label="Phone Number"
                        placeholder="+44 7700 900000"
                        value={referenceFormData.phone}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, phone: e.target.value })}
                        leftSection={<Phone size={16} />}
                    />
                    <TextInput
                        label="Address"
                        placeholder="Company address"
                        value={referenceFormData.address}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, address: e.target.value })}
                    />
                    <Textarea
                        label="Notes"
                        placeholder="Additional information (optional)"
                        value={referenceFormData.notes}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, notes: e.target.value })}
                        minRows={3}
                    />
                    <Group justify="flex-end" mt="md">
                        <Button variant="default" onClick={() => setProfessionalRefModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            color="brandBlue"
                            loading={referenceLoading}
                            onClick={async () => {
                                if (!referenceFormData.name || !referenceFormData.position || !referenceFormData.company || !referenceFormData.email) {
                                    notifications.show({
                                        title: 'Validation Error',
                                        message: 'Please fill in all required fields',
                                        color: 'red',
                                    });
                                    return;
                                }
                                if (isCompanyEmail(referenceFormData.email) && !refCompanyEmailConfirmed) {
                                    notifications.show({
                                        title: 'Confirmation needed',
                                        message: 'Please confirm that this referee is independent of the company.',
                                        color: 'orange',
                                    });
                                    return;
                                }
                                setReferenceLoading(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    const targetStaffId = profile?.id;
                                    if (!targetStaffId) {
                                        throw new Error('Staff profile ID not found');
                                    }
                                    
                                    const response = await axios.post(
                                        '/api/v1/references/send',
                                        {
                                            staffId: targetStaffId,
                                            referenceType: 'professional',
                                            name: referenceFormData.name,
                                            email: referenceFormData.email,
                                            phone: referenceFormData.phone,
                                            relationship: referenceFormData.position,
                                            yearsKnown: referenceFormData.notes,
                                            message: referenceFormData.notes,
                                            companyEmailConfirmed: refCompanyEmailConfirmed || undefined,
                                        },
                                        {
                                            headers: { Authorization: `Bearer ${token}` },
                                        }
                                    );

                                    if (response.data.success) {
                                        notifications.show({
                                            title: 'Success',
                                            message: 'Reference request sent successfully. The referee will receive an email with a secure link to complete the form.',
                                            color: '#267FBA',
                                        });
                                        setProfessionalRefModal(false);
                                        setReferenceFormData({
                                            name: '',
                                            position: '',
                                            company: '',
                                            email: '',
                                            phone: '',
                                            relationship: '',
                                            address: '',
                                            notes: ''
                                        });
                                        // Refresh references list if needed
                                        const targetUserId = profile?.user?.id || id;
                                        if (targetUserId) {
                                            try {
                                                const refsResponse = await axios.get(`/api/v1/staff/${targetUserId}/references`, {
                                                    headers: { Authorization: `Bearer ${token}` }
                                                });
                                                setReferences(refsResponse.data || []);
                                            } catch (err) {
                                                console.error('Failed to refresh references:', err);
                                            }
                                        }
                                    }
                                } catch (error: any) {
                                    const errorMessage = error.response?.data?.message || error.message || 'Failed to send reference request';
                                    notifications.show({
                                        title: 'Error',
                                        message: errorMessage,
                                        color: 'red',
                                    });
                                } finally {
                                    setReferenceLoading(false);
                                }
                            }}
                        >
                            Save Reference
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            {/* Personal Reference Modal */}
            <Modal
                opened={personalRefModal}
                onClose={() => setPersonalRefModal(false)}
                title={
                    <Group>
                        <User size={20} />
                        <Title order={4}>Character Reference</Title>
                    </Group>
                }
                centered
                size="lg"
                radius="md"
            >
                <Stack gap="md">
                    <TextInput
                        label="Referee's Name"
                        placeholder="Enter referee's full name"
                        value={referenceFormData.name}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, name: e.target.value })}
                        required
                        leftSection={<User size={16} />}
                    />
                    <TextInput
                        label="Relationship"
                        placeholder="e.g., Friend, Colleague, Neighbour"
                        value={referenceFormData.relationship}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, relationship: e.target.value })}
                        required
                    />
                    <TextInput
                        label="Referee's Email"
                        placeholder="referee@example.com"
                        type="email"
                        value={referenceFormData.email}
                        onChange={(e) => {
                            setReferenceFormData({ ...referenceFormData, email: e.target.value });
                            setRefCompanyEmailConfirmed(false);
                        }}
                        required
                        leftSection={<Mail size={16} />}
                    />
                    <CompanyEmailConfirm
                        email={referenceFormData.email}
                        checked={refCompanyEmailConfirmed}
                        onChange={setRefCompanyEmailConfirmed}
                    />
                    <TextInput
                        label="Phone Number"
                        placeholder="+44 7700 900000"
                        value={referenceFormData.phone}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, phone: e.target.value })}
                        required
                        leftSection={<Phone size={16} />}
                    />
                    <TextInput
                        label="Address"
                        placeholder="Home address"
                        value={referenceFormData.address}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, address: e.target.value })}
                    />
                    <Textarea
                        label="Notes"
                        placeholder="Additional information (optional)"
                        value={referenceFormData.notes}
                        onChange={(e) => setReferenceFormData({ ...referenceFormData, notes: e.target.value })}
                        minRows={3}
                    />
                    <Group justify="flex-end" mt="md">
                        <Button variant="default" onClick={() => setPersonalRefModal(false)}>
                            Cancel
                        </Button>
                        <Button
                            color="grape"
                            loading={referenceLoading}
                            onClick={async () => {
                                if (!referenceFormData.name || !referenceFormData.relationship || !referenceFormData.email || !referenceFormData.phone) {
                                    notifications.show({
                                        title: 'Validation Error',
                                        message: 'Please fill in all required fields',
                                        color: 'red',
                                    });
                                    return;
                                }
                                if (isCompanyEmail(referenceFormData.email) && !refCompanyEmailConfirmed) {
                                    notifications.show({
                                        title: 'Confirmation needed',
                                        message: 'Please confirm that this referee is independent of the company.',
                                        color: 'orange',
                                    });
                                    return;
                                }
                                setReferenceLoading(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    const targetStaffId = profile?.id;
                                    if (!targetStaffId) {
                                        throw new Error('Staff profile ID not found');
                                    }
                                    
                                    const response = await axios.post(
                                        '/api/v1/references/send',
                                        {
                                            staffId: targetStaffId,
                                            referenceType: 'personal',
                                            name: referenceFormData.name,
                                            email: referenceFormData.email,
                                            phone: referenceFormData.phone,
                                            relationship: referenceFormData.relationship,
                                            yearsKnown: referenceFormData.notes,
                                            message: referenceFormData.notes,
                                            companyEmailConfirmed: refCompanyEmailConfirmed || undefined,
                                        },
                                        {
                                            headers: { Authorization: `Bearer ${token}` },
                                        }
                                    );

                                    if (response.data.success) {
                                        notifications.show({
                                            title: 'Success',
                                            message: 'Reference request sent successfully. The referee will receive an email with a secure link to complete the form.',
                                            color: '#267FBA',
                                        });
                                        setPersonalRefModal(false);
                                        setReferenceFormData({
                                            name: '',
                                            position: '',
                                            company: '',
                                            email: '',
                                            phone: '',
                                            relationship: '',
                                            address: '',
                                            notes: ''
                                        });
                                        // Refresh references list if needed
                                        const targetUserId = profile?.user?.id || id;
                                        if (targetUserId) {
                                            try {
                                                const refsResponse = await axios.get(`/api/v1/staff/${targetUserId}/references`, {
                                                    headers: { Authorization: `Bearer ${token}` }
                                                });
                                                setReferences(refsResponse.data || []);
                                            } catch (err) {
                                                console.error('Failed to refresh references:', err);
                                            }
                                        }
                                    }
                                } catch (error: any) {
                                    const errorMessage = error.response?.data?.message || error.message || 'Failed to send reference request';
                                    notifications.show({
                                        title: 'Error',
                                        message: errorMessage,
                                        color: 'red',
                                    });
                                } finally {
                                    setReferenceLoading(false);
                                }
                            }}
                        >
                            Save Reference
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            {/* ═══════ Supervision Form Modal (Branded) ═══════ */}
            <Modal
                opened={supervisionFormModal}
                onClose={() => { setSupervisionFormModal(false); setIsViewMode(false); setEditingReviewFormId(null); }}
                title={null}
                fullScreen
                radius={0}
                transitionProps={{ transition: 'fade', duration: 200 }}
                styles={fullScreenFormModalStyles}
            >
                    <Box
                        style={{
                            position: 'sticky',
                            top: 0,
                            zIndex: 100,
                            background: 'white',
                            borderBottom: '1px solid #e9ecef',
                            padding: '12px 20px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 16,
                        }}
                    >
                        <Text fw={700} size="lg">{reviewFormSubType} Supervision</Text>
                        <ActionIcon
                            variant="subtle"
                            color="gray"
                            size="lg"
                            onClick={() => {
                                setSupervisionFormModal(false);
                                setIsViewMode(false);
                                setEditingReviewFormId(null);
                            }}
                        >
                            <X size={20} />
                        </ActionIcon>
                    </Box>
                    <Box p="xl" pb={60}>
                        <Paper p={0} radius="lg" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                            {/* Header */}
                            <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '22px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Box>
                                    <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                    <Text size="lg" fw={800} c="white" mt={4}>One to One Supervision Recording Form</Text>
                                    <Text size="sm" c="rgba(255,255,255,0.8)" mt={2}>{reviewFormSubType}</Text>
                                </Box>
                                <img src="/assets/logo.png" alt="Logo" style={{ height: 55, borderRadius: '50%', background: 'white', padding: '4px' }} />
                            </Box>

                            <Box p="xl">
                                {/* ── Staff info ── */}
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Name of Supervisee" required value={reviewFormData.superviseeName}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setReviewFormData(p => ({ ...p, superviseeName: e.target.value }))} />
                                    <TextInput label="Name of Supervisor" value={reviewFormData.supervisorName}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setReviewFormData(p => ({ ...p, supervisorName: e.target.value }))} />
                                </SimpleGrid>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="lg">
                                    <TextInput label="Date" type="date" required value={reviewFormData.supervisionDate}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setReviewFormData(p => ({ ...p, supervisionDate: e.target.value }))} />
                                    {reviewFormSubType !== '2nd Year 6th Month' && (
                                        <TextInput label="Supervision Frequency" value={reviewFormData.supervisionFrequency}
                                            readOnly={isViewMode && !isAdmin}
                                            onChange={e => setReviewFormData(p => ({ ...p, supervisionFrequency: e.target.value }))} />
                                    )}
                                </SimpleGrid>

                                <Box style={{ borderTop: '2px solid #139639' }} pt="lg">
                                    {/* ── 1st Year 6th Month Questions ── */}
                                    {reviewFormSubType === '1st Year 6th Month' && (
                                        <>
                                            <Textarea label="Review of Previous Actions / Supervision Topics" minRows={3} mb="md"
                                                value={reviewFormData.agreedActionsLastReview} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, agreedActionsLastReview: e.target.value }))} />
                                            <Textarea label="How did you find your role as a care staff member, and what have you learned?" minRows={3} mb="md"
                                                value={reviewFormData.roleExperience} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, roleExperience: e.target.value }))} />
                                            <Textarea label="What new skills have I used as a care staff member?" minRows={3} mb="md"
                                                value={reviewFormData.newSkillsUsed} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, newSkillsUsed: e.target.value }))} />
                                            <Textarea label="What challenges have I faced since my last review, and how have I managed and overcome them?" minRows={3} mb="md"
                                                value={reviewFormData.challengesFaced} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, challengesFaced: e.target.value }))} />
                                            <Textarea label="How do I continue to apply the knowledge I gained from training and qualifications I have achieved in my everyday work?" minRows={3} mb="md"
                                                value={reviewFormData.trainingImplementation} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, trainingImplementation: e.target.value }))} />
                                            <Textarea label="What do I want to learn for my personal development, and how can I put this learning into practice?" minRows={3} mb="md"
                                                value={reviewFormData.personalDevelopment} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, personalDevelopment: e.target.value }))} />
                                            <Textarea label="What do I want to achieve before my next supervision?" minRows={3} mb="md"
                                                value={reviewFormData.goalsBeforeNextSupervision} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, goalsBeforeNextSupervision: e.target.value }))} />
                                        </>
                                    )}

                                    {/* ── 2nd Year 6th Month Questions ── */}
                                    {reviewFormSubType === '2nd Year 6th Month' && (
                                        <>
                                            <Textarea label="Actions from the previous work performance reviews" minRows={3} mb="md"
                                                value={reviewFormData.agreedActionsLastReview} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, agreedActionsLastReview: e.target.value }))} />
                                            <Textarea label="What has been my biggest achievement since my last supervision?" minRows={3} mb="md"
                                                value={reviewFormData.biggestAchievement} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, biggestAchievement: e.target.value }))} />
                                            <Textarea label="How do I continue to demonstrate the organisation's values in my everyday work?" minRows={3} mb="md"
                                                value={reviewFormData.organisationValues} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, organisationValues: e.target.value }))} />
                                            <Textarea label="What challenges have I faced since my last supervision, and how have I managed and overcome them?" minRows={3} mb="md"
                                                value={reviewFormData.challengesFaced} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, challengesFaced: e.target.value }))} />
                                            <Textarea label="Are there any challenges that remain? If so, what do I need to help me overcome them?" minRows={3} mb="md"
                                                value={reviewFormData.remainingChallenges} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, remainingChallenges: e.target.value }))} />
                                            <Textarea label="What learning and development have I done since my last supervision, and how have I put this learning into practice? Include information about any future learning opportunities." minRows={3} mb="md"
                                                value={reviewFormData.learningAndDevelopment} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, learningAndDevelopment: e.target.value }))} />
                                            <Textarea label="What do I want to achieve before my next supervision?" minRows={3} mb="md"
                                                value={reviewFormData.goalsBeforeNextSupervision} readOnly={isViewMode && !isAdmin}
                                                onChange={e => setReviewFormData(p => ({ ...p, goalsBeforeNextSupervision: e.target.value }))} />
                                        </>
                                    )}

                                    {/* ── Common fields for both ── */}
                                    <Box style={{ borderTop: '2px solid #267FBA' }} pt="lg" mt="lg">
                                        <Textarea label="Feedback from supervisor:" minRows={3} mb="md"
                                            value={reviewFormData.supervisorFeedback} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setReviewFormData(p => ({ ...p, supervisorFeedback: e.target.value }))} />
                                        <Textarea label="Other areas of discussion:" minRows={3} mb="md"
                                            value={reviewFormData.otherDiscussionAreas} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setReviewFormData(p => ({ ...p, otherDiscussionAreas: e.target.value }))} />
                                        <Textarea label="Agreed actions:" minRows={3} mb="md"
                                            value={reviewFormData.agreedActions} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setReviewFormData(p => ({ ...p, agreedActions: e.target.value }))} />
                                    </Box>

                                    {/* ── Signatures ── */}
                                    <Box style={{ borderTop: '2px solid #139639' }} pt="lg" mt="lg">
                                        <SimpleGrid cols={{ base: 1, sm: 2 }}>
                                            <Paper withBorder p="md" radius="md" style={{ borderColor: '#267FBA', background: !isAdmin ? '#f0fff4' : 'white' }}>
                                                <Text fw={700} size="sm" c="#267FBA" mb={4}>Supervisee Signed</Text>
                                                <TextInput label="Name" size="sm" mb="xs" value={reviewFormData.superviseeName} readOnly />
                                                {!isAdmin ? (
                                                    <ElectronicSignatureField
                                                        value={reviewFormData.superviseeSignature}
                                                        onChange={(name) => {
                                                            const today = new Date().toISOString().split('T')[0];
                                                            setReviewFormData(p => ({
                                                                ...p,
                                                                superviseeSignature: name,
                                                                superviseeSignatureDate: p.superviseeSignatureDate || today,
                                                            }));
                                                        }}
                                                        onBlur={async (name) => {
                                                            const trimmed = name.trim();
                                                            if (!trimmed || isDrawnSignature(name)) return;
                                                            const today = reviewFormData.superviseeSignatureDate || new Date().toISOString().split('T')[0];
                                                            try {
                                                                const token = localStorage.getItem('token');
                                                                await axios.put(
                                                                    `/api/v1/staff/review-forms/${editingReviewFormId}`,
                                                                    { careStaffSignature: trimmed, careStaffDate: today },
                                                                    { headers: { Authorization: `Bearer ${token}` } }
                                                                );
                                                                notifications.show({ title: 'Signed', message: 'Your signature has been saved.', color: '#267FBA' });
                                                                const targetUserId = profile?.user?.id || profile?.id || id;
                                                                const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, { headers: { Authorization: `Bearer ${token}` } });
                                                                setReviewForms(reviewFormsRes.data);
                                                            } catch (err) {
                                                                notifications.show({ title: 'Error', message: 'Failed to save signature.', color: 'red' });
                                                            }
                                                        }}
                                                    />
                                                ) : (
                                                    <ElectronicSignatureField
                                                        value={reviewFormData.superviseeSignature}
                                                        onChange={(name) => {
                                                            const today = new Date().toISOString().split('T')[0];
                                                            setReviewFormData(p => ({
                                                                ...p,
                                                                superviseeSignature: name,
                                                                superviseeSignatureDate: p.superviseeSignatureDate || today,
                                                            }));
                                                        }}
                                                    />
                                                )}
                                                <TextInput label="Date" type="date" size="sm" mt="xs" value={reviewFormData.superviseeSignatureDate}
                                                    readOnly={isViewMode && !isAdmin}
                                                    onChange={e => setReviewFormData(p => ({ ...p, superviseeSignatureDate: e.target.value }))} />
                                            </Paper>
                                            <Paper withBorder p="md" radius="md" style={{ borderColor: '#139639' }}>
                                                <Text fw={700} size="sm" c="#139639" mb={4}>Supervisor Signed</Text>
                                                <TextInput label="Name" size="sm" mb="xs" value={reviewFormData.supervisorName} readOnly />
                                                {isAdmin ? (
                                                    <ElectronicSignatureField
                                                        value={reviewFormData.supervisorSignature}
                                                        onChange={(name) => setReviewFormData(p => ({ ...p, supervisorSignature: name }))}
                                                    />
                                                ) : (
                                                    <>
                                                        {reviewFormData.supervisorSignature ? (
                                                            <ElectronicSignatureField value={reviewFormData.supervisorSignature} readOnly />
                                                        ) : (
                                                            <Paper withBorder p="md" style={{ textAlign: 'center', minHeight: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}>
                                                                <Text size="sm" c="dimmed">Awaiting supervisor signature</Text>
                                                            </Paper>
                                                        )}
                                                    </>
                                                )}
                                                <TextInput label="Date" type="date" size="sm" mt="xs" value={reviewFormData.supervisorSignatureDate}
                                                    readOnly={!isAdmin}
                                                    onChange={e => setReviewFormData(p => ({ ...p, supervisorSignatureDate: e.target.value }))} />
                                            </Paper>
                                        </SimpleGrid>
                                    </Box>
                                </Box>
                            </Box>
                        </Paper>

                        {/* ── Action buttons ── */}
                        <Group justify="flex-end" mt="xl">
                            <Button variant="default" onClick={() => { setSupervisionFormModal(false); setIsViewMode(false); setEditingReviewFormId(null); }}>
                                {isViewMode && !isAdmin ? 'Close' : 'Cancel'}
                            </Button>
                            {(isAdmin || (!isAdmin && isViewMode)) && (
                                <Button
                                    loading={reviewFormLoading}
                                    style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)' }}
                                    onClick={async () => {
                                        if (!reviewFormData.superviseeName || !reviewFormData.supervisionDate) {
                                            notifications.show({ title: 'Validation', message: 'Please fill in required fields', color: 'red' });
                                            return;
                                        }
                                        setReviewFormLoading(true);
                                        try {
                                            const token = localStorage.getItem('token');
                                            const targetUserId = profile?.user?.id || profile?.id || id;
                                            const supervisionPayload = {
                                                formType: 'supervision',
                                                formSubType: reviewFormSubType,
                                                staffName: reviewFormData.staffName || reviewFormData.superviseeName,
                                                startDate: reviewFormData.startDate || null,
                                                dateOfReview: reviewFormData.supervisionDate || reviewFormData.dateOfReview,
                                                documentationComments: JSON.stringify({
                                                    type: 'supervision',
                                                    data: {
                                                        superviseeName: reviewFormData.superviseeName,
                                                        supervisorName: reviewFormData.supervisorName,
                                                        supervisionDate: reviewFormData.supervisionDate,
                                                        supervisionFrequency: reviewFormData.supervisionFrequency,
                                                        agreedActionsLastReview: reviewFormData.agreedActionsLastReview,
                                                        roleExperience: reviewFormData.roleExperience,
                                                        newSkillsUsed: reviewFormData.newSkillsUsed,
                                                        challengesFaced: reviewFormData.challengesFaced,
                                                        trainingImplementation: reviewFormData.trainingImplementation,
                                                        personalDevelopment: reviewFormData.personalDevelopment,
                                                        goalsBeforeNextSupervision: reviewFormData.goalsBeforeNextSupervision,
                                                        supervisorFeedback: reviewFormData.supervisorFeedback,
                                                        otherDiscussionAreas: reviewFormData.otherDiscussionAreas,
                                                        agreedActions: reviewFormData.agreedActions,
                                                        superviseeSignature: reviewFormData.superviseeSignature,
                                                        superviseeSignatureDate: reviewFormData.superviseeSignatureDate,
                                                        supervisorSignature: reviewFormData.supervisorSignature,
                                                        supervisorSignatureDate: reviewFormData.supervisorSignatureDate,
                                                        biggestAchievement: reviewFormData.biggestAchievement,
                                                        organisationValues: reviewFormData.organisationValues,
                                                        remainingChallenges: reviewFormData.remainingChallenges,
                                                        learningAndDevelopment: reviewFormData.learningAndDevelopment
                                                    }
                                                }),
                                                careStaffSignature: reviewFormData.superviseeSignature || null,
                                                careStaffDate: reviewFormData.superviseeSignatureDate || null,
                                                reviewerSignature: reviewFormData.supervisorSignature || null,
                                                reviewerDate: reviewFormData.supervisorSignatureDate || null,
                                            };
                                            if (editingReviewFormId) {
                                                await axios.put(`/api/v1/staff/review-forms/${editingReviewFormId}`, supervisionPayload,
                                                    { headers: { Authorization: `Bearer ${token}` } });
                                                notifications.show({ title: 'Updated', message: 'Supervision form updated', color: '#267FBA' });
                                            } else {
                                                await axios.post(`/api/v1/staff/${targetUserId}/review-forms`, supervisionPayload,
                                                    { headers: { Authorization: `Bearer ${token}` } });
                                                notifications.show({ title: 'Saved', message: 'Supervision form saved', color: '#267FBA' });
                                            }
                                            const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`,
                                                { headers: { Authorization: `Bearer ${token}` } });
                                            setReviewForms(reviewFormsRes.data);
                                            setSupervisionFormModal(false);
                                            setIsViewMode(false);
                                            setEditingReviewFormId(null);
                                        } catch (error: any) {
                                            let errorMessage = 'Failed to save supervision form';
                                            if (error.response?.status === 401) {
                                                errorMessage = 'Session expired. Please login again.';
                                                localStorage.removeItem('token'); localStorage.removeItem('role');
                                                setTimeout(() => { window.location.href = '/login'; }, 1500);
                                            } else if (error.response?.status === 403) {
                                                errorMessage = 'You do not have permission.';
                                            } else if (error.response?.data?.message) {
                                                errorMessage = error.response.data.message;
                                            }
                                            notifications.show({ title: 'Error', message: errorMessage, color: 'red' });
                                        } finally {
                                            setReviewFormLoading(false);
                                        }
                                    }}
                                >
                                    {isViewMode && !isAdmin ? 'Save Signature' : 'Save Supervision'}
                                </Button>
                            )}
                        </Group>
                    </Box>
            </Modal>

            <Modal
                opened={selfReviewModal}
                onClose={() => { setSelfReviewModal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}
                title={null}
                fullScreen
                radius={0}
                styles={fullScreenFormModalStyles}
            >
                    <Box style={{ position: 'sticky', top: 0, zIndex: 100, background: 'white', borderBottom: '1px solid #e9ecef', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <Text fw={700} size="lg">{reviewFormSubType === 'Appraisal Form 4 Self Review' ? 'Annual Appraisal Performance Form 4 - Self Review' : 'Annual Appraisal Performance Form 3 - Self Review'}</Text>
                        <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => { setSelfReviewModal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}><X size={20} /></ActionIcon>
                    </Box>
                    <Box p="xl" pb={60}>
                        <Paper p={0} radius="lg" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                            <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '22px 28px' }}>
                                <Text size="xl" fw={900} c="white" tt="uppercase">Lets Care All</Text>
                                <Text size="lg" fw={800} c="white" mt={4}>Annual Performance & Development Self Review</Text>
                            </Box>
                            <Box p="xl">
                                {(() => {
                                    const form4 = reviewFormSubType === 'Appraisal Form 4 Self Review';
                                    const q = form4 ? {
                                        p1: '1. What areas of your practice would you like to take to the next level during next year?',
                                        p2: '2. Reflect on the objectives agreed at your previous appraisal. Which have you completed, which are ongoing, and what evidence demonstrates your progress? Include examples of improvements in practice, feedback received, learning applied, or responsibilities taken on.',
                                        p3: '3. What are your strongest areas of practice? Consider independence, person-centred care, communication, safeguarding awareness, responding to changing needs, teamwork, professional judgement and reliability.',
                                        p4: '4. Which aspects of your practice still require development? Explain what you have learned from these areas and what support or experience would help you progress further.',
                                        p5: '5. What are your proposed development priorities for your next year? Consider complex needs, care planning, quality improvement, safeguarding, documentation, communication, mentoring or taking on appropriate additional responsibility.',
                                        d1: '1. What learning, experience, feedback, supervision, coaching or training has had the greatest impact on your practice previously? Give examples of how you applied that learning.',
                                        d2: '2. How has your increased experience changed the way you prioritise tasks, communicate with others, recognise risk and respond to changes in service-user needs?',
                                        d3: '3. What challenges have limited your development this year? What practical support, supervision or opportunities would help you progress to the next level of practice?',
                                        d4: '4. What additional training or development would be valuable for next year? Consider complex needs, safeguarding, communication, documentation, care planning, leadership/team responsibilities or other relevant areas.',
                                        d5: '5. Looking back over last year, what changes have you noticed in your confidence, professional judgement, communication and ability to work independently? What would you like your next stage of development to look like?',
                                        b1: '1. What aspects of care work give you the greatest sense of purpose and professional satisfaction? How do these motivate you to maintain standards and continue learning?',
                                        b2: '2. What workplace situations can affect your motivation or make it harder to perform at your best? How do you manage these situations constructively and maintain professional standards?',
                                        b3: '3. How do you contribute beyond your individual duties to the effectiveness of the team? Give examples of supporting colleagues, sharing information, encouraging good practice, handling disagreements professionally, or helping maintain a positive working environment.',
                                    } : {
                                        p1: '1. To what extent have you been successful in meeting your job/role responsibilities (see job description)',
                                        p2: '2. To what extent have you been successful in achieving the work goals that were agreed during the last review?',
                                        p3: '3. In what areas of your role do you feel that you have particular strengths?',
                                        p4: '4. In what areas of your role do you feel that you have particular weakness?',
                                        p5: '5. What objectives would you like to propose for the next 12 months?',
                                        d1: 'What professional development have you undertaken in the last 12 months (this does not have to be a training course and may include secondments, coaching or other activities that have enhanced your skills, knowledge and competence)?',
                                        d2: 'How has this helped you work more effectively?',
                                        d3: '2. Note any particular constraints you have experienced in the last 12 months. Are there any areas in your role where you feel you would like additional support and development to be able to do the work more effectively?',
                                        d4: '3. Do you have any training and development requirements?',
                                        d5: '4. How do you feel you have progressed personally and professionally in your role?',
                                        b1: '1. What motivates you?',
                                        b2: '2. What demotivates you?',
                                        b3: '3. How do you contribute to the dynamics of the office/team?',
                                    };
                                    return (
                                        <>
                                <Text size="sm" fw={700} mb="md">SELF REVIEW please provide examples to the questions where possible</Text>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Staff Name" required value={selfReviewData.staffName} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, staffName: e.target.value }))} />
                                    <TextInput label="Appraiser" value={selfReviewData.appraiser} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, appraiser: e.target.value }))} />
                                    <TextInput label="Job Title" value={selfReviewData.jobTitle} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, jobTitle: e.target.value }))} />
                                    <TextInput label="Date" type="date" value={selfReviewData.date} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, date: e.target.value }))} />
                                </SimpleGrid>
                                <Text fw={800} c="#139639" mb="xs">Performance</Text>
                                <Textarea label={q.p1} minRows={3} mb="sm" value={selfReviewData.meetResponsibilities} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, meetResponsibilities: e.target.value }))} />
                                <Textarea label={q.p2} minRows={3} mb="sm" value={selfReviewData.achieveGoals} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, achieveGoals: e.target.value }))} />
                                <Textarea label={q.p3} minRows={3} mb="sm" value={selfReviewData.strengths} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, strengths: e.target.value }))} />
                                <Textarea label={q.p4} minRows={3} mb="sm" value={selfReviewData.weakness} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, weakness: e.target.value }))} />
                                <Textarea label={q.p5} minRows={3} mb="lg" value={selfReviewData.proposedObjectives} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, proposedObjectives: e.target.value }))} />
                                <Text fw={800} c="#139639" mb="xs">Personal/Professional Development</Text>
                                <Textarea label={q.d1} minRows={3} mb="sm" value={selfReviewData.developmentUndertaken} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, developmentUndertaken: e.target.value }))} />
                                <Textarea label={q.d2} minRows={3} mb="sm" value={selfReviewData.developmentHelped} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, developmentHelped: e.target.value }))} />
                                <Textarea label={q.d3} minRows={3} mb="sm" value={selfReviewData.constraints} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, constraints: e.target.value }))} />
                                <Textarea label={q.d4} minRows={3} mb="sm" value={selfReviewData.trainingRequirements} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, trainingRequirements: e.target.value }))} />
                                <Textarea label={q.d5} minRows={3} mb="lg" value={selfReviewData.personalProgress} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, personalProgress: e.target.value }))} />
                                <Text fw={800} c="#139639" mb="xs">Behaviour</Text>
                                <Textarea label={q.b1} minRows={3} mb="sm" value={selfReviewData.motivates} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, motivates: e.target.value }))} />
                                <Textarea label={q.b2} minRows={3} mb="sm" value={selfReviewData.demotivates} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, demotivates: e.target.value }))} />
                                <Textarea label={q.b3} minRows={3} mb="lg" value={selfReviewData.teamDynamics} readOnly={isViewMode && !isAdmin} onChange={e => setSelfReviewData(p => ({ ...p, teamDynamics: e.target.value }))} />
                                        </>
                                    );
                                })()}
                                <ElectronicSignatureField
                                    value={selfReviewData.signature}
                                    readOnly={isViewMode && !isAdmin}
                                    onChange={(name) => setSelfReviewData(p => ({ ...p, signature: name, signatureDate: p.signatureDate || new Date().toISOString().split('T')[0] }))}
                                />
                                <TextInput label="Date" type="date" mt="xs" maw={280} value={selfReviewData.signatureDate} onChange={e => setSelfReviewData(p => ({ ...p, signatureDate: e.target.value }))} />
                            </Box>
                        </Paper>
                        <Group justify="flex-end" mt="xl">
                            <Button variant="default" onClick={() => { setSelfReviewModal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}>Cancel</Button>
                            <Button loading={reviewFormLoading} style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)' }} onClick={async () => {
                                if (!selfReviewData.staffName || !selfReviewData.date) {
                                    notifications.show({ title: 'Validation', message: 'Staff name and date are required', color: 'red' });
                                    return;
                                }
                                setReviewFormLoading(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    const targetUserId = profile?.user?.id || profile?.id || id;
                                    const payload = {
                                        formType: 'appraisal',
                                        formSubType: reviewFormSubType === 'Appraisal Form 4 Self Review' ? 'Appraisal Form 4 Self Review' : 'Appraisal Form 3 Self Review',
                                        staffName: selfReviewData.staffName,
                                        dateOfReview: selfReviewData.date,
                                        documentationComments: JSON.stringify({ type: 'appraisalForm3SelfReview', data: selfReviewData }),
                                        careStaffSignature: selfReviewData.signature || null,
                                        careStaffDate: selfReviewData.signatureDate || null,
                                    };
                                    if (editingAppraisalFormId) {
                                        await axios.put(`/api/v1/staff/review-forms/${editingAppraisalFormId}`, payload, { headers: { Authorization: `Bearer ${token}` } });
                                    } else {
                                        await axios.post(`/api/v1/staff/${targetUserId}/review-forms`, payload, { headers: { Authorization: `Bearer ${token}` } });
                                    }
                                    const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, { headers: { Authorization: `Bearer ${token}` } });
                                    setReviewForms(reviewFormsRes.data);
                                    notifications.show({ title: 'Saved', message: 'Self review saved', color: '#267FBA' });
                                    setSelfReviewModal(false);
                                    setEditingAppraisalFormId(null);
                                } catch (error: any) {
                                    notifications.show({ title: 'Error', message: error.response?.data?.message || 'Failed to save form', color: 'red' });
                                } finally {
                                    setReviewFormLoading(false);
                                }
                            }}>Save</Button>
                        </Group>
                    </Box>
            </Modal>

            <Modal
                opened={form3Modal}
                onClose={() => { setForm3Modal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}
                title={null}
                fullScreen
                radius={0}
                styles={fullScreenFormModalStyles}
            >
                    <Box style={{ position: 'sticky', top: 0, zIndex: 100, background: 'white', borderBottom: '1px solid #e9ecef', padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <Text fw={700} size="lg">{reviewFormSubType === 'Appraisal Form 4' ? 'Annual Appraisal Performance Form 4 - Objectives' : 'Annual Appraisal Performance Form 3 - Objectives'}</Text>
                        <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => { setForm3Modal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}><X size={20} /></ActionIcon>
                    </Box>
                    <Box p="xl" pb={60}>
                        <Paper p={0} radius="lg" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                            <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '22px 28px' }}>
                                <Text size="xl" fw={900} c="white" tt="uppercase">Lets Care All</Text>
                                <Text size="lg" fw={800} c="white" mt={4}>Annual Performance & Development Review</Text>
                            </Box>
                            <Box p="xl">
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Staff Name" required value={form3Data.staffName} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => ({ ...p, staffName: e.target.value }))} />
                                    <TextInput label="Appraiser" value={form3Data.appraiser} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => ({ ...p, appraiser: e.target.value }))} />
                                    <TextInput label="Job Title" value={form3Data.jobTitle} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => ({ ...p, jobTitle: e.target.value }))} />
                                    <TextInput label="Date" type="date" value={form3Data.date} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => ({ ...p, date: e.target.value }))} />
                                </SimpleGrid>
                                <Textarea label="Summarise the review discussion, noting all aspects of the discussion including responses to the questions. Provide examples of achievements or non-achievements" minRows={6} mb="lg" value={form3Data.summary} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => ({ ...p, summary: e.target.value }))} />
                                <Text fw={800} mb="xs" c="#139639">OBJECTIVES FOR NEXT YEAR</Text>
                                <Text size="sm" mb="sm">Agreed objectives for the coming year</Text>
                                {form3Data.objectives.map((row, idx) => (
                                    <SimpleGrid key={idx} cols={{ base: 1, sm: 2 }} mb="sm">
                                        <Textarea label="Agreed objectives for the coming year" minRows={2} value={row.objective} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => { const objectives = [...p.objectives]; objectives[idx] = { ...objectives[idx], objective: e.target.value }; return { ...p, objectives }; })} />
                                        <Textarea label="How will this be achieved?" minRows={2} value={row.how} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => { const objectives = [...p.objectives]; objectives[idx] = { ...objectives[idx], how: e.target.value }; return { ...p, objectives }; })} />
                                        <TextInput label="Date to be achieved" type="date" value={row.dateAchieved} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => { const objectives = [...p.objectives]; objectives[idx] = { ...objectives[idx], dateAchieved: e.target.value }; return { ...p, objectives }; })} />
                                        <Textarea label={reviewFormSubType === 'Appraisal Form 4' ? 'Evidence demonstrating achievements of objectives' : 'Evidence demonstrating achievement of objectives'} minRows={2} value={row.evidence} readOnly={isViewMode && !isAdmin} onChange={e => setForm3Data(p => { const objectives = [...p.objectives]; objectives[idx] = { ...objectives[idx], evidence: e.target.value }; return { ...p, objectives }; })} />
                                    </SimpleGrid>
                                ))}
                                {!(isViewMode && !isAdmin) && (
                                    <Button variant="light" size="xs" mb="lg" onClick={() => setForm3Data(p => ({ ...p, objectives: [...p.objectives, { objective: '', how: '', dateAchieved: '', evidence: '' }] }))}>+ Add objective</Button>
                                )}
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="lg">
                                    <Box>
                                        <ElectronicSignatureField value={form3Data.employeeSignature} readOnly={isViewMode && !isAdmin} onChange={(name) => setForm3Data(p => ({ ...p, employeeSignature: name, employeeDate: p.employeeDate || new Date().toISOString().split('T')[0] }))} />
                                        <TextInput label="Date" type="date" mt="xs" value={form3Data.employeeDate} onChange={e => setForm3Data(p => ({ ...p, employeeDate: e.target.value }))} />
                                    </Box>
                                    <Box>
                                        <ElectronicSignatureField value={form3Data.appraiserSignature} readOnly={isViewMode && !isAdmin} onChange={(name) => setForm3Data(p => ({ ...p, appraiserSignature: name, appraiserDate: p.appraiserDate || new Date().toISOString().split('T')[0] }))} />
                                        <TextInput label="Date" type="date" mt="xs" value={form3Data.appraiserDate} onChange={e => setForm3Data(p => ({ ...p, appraiserDate: e.target.value }))} />
                                    </Box>
                                </SimpleGrid>
                                <Text fw={800} mb={4}>Recommended Final Performance Rating and Review</Text>
                                <Text size="sm" mb="sm">Please review the information above and provide your recommended overall performance rating for the employee. This recommendation will be reviewed and confirmed by a member of the Senior Management Team before final approval.</Text>
                                {reviewFormSubType === 'Appraisal Form 4' ? (
                                    <>
                                        <Select label="Recommended rating" mb="md" data={[
                                            { value: 'DEVELOPING PRACTICE', label: 'Developing Practice' },
                                            { value: 'ESTABLISHED PRACTICE', label: 'Established Practice' },
                                            { value: 'ADVANCED PRACTICE', label: 'Advanced Practice' },
                                            { value: 'ROLE MODEL PRACTICE', label: 'Role Model Practice' },
                                        ]} value={form3Data.rating} onChange={v => setForm3Data(p => ({ ...p, rating: v || '' }))} />
                                        <Text fw={700} size="sm" mb={6}>Assessment criteria</Text>
                                        <Stack gap={6}>
                                            <Text size="sm"><b>Developing Practice.</b> Performance is progressing toward the expected Year 4 standard. Some areas require closer support, development or more consistent application of procedures.</Text>
                                            <Text size="sm"><b>Established Practice.</b> Consistently demonstrates the expected Year 4 standard, works reliably and independently within competence, and applies learning appropriately to day-to-day care.</Text>
                                            <Text size="sm"><b>Advanced Practice.</b> Frequently demonstrates practice beyond routine expectations, uses sound professional judgement, contributes to quality and team effectiveness, and supports improvements in practice.</Text>
                                            <Text size="sm"><b>Role Model Practice.</b> Consistently demonstrates a high level of professional practice, positively influences colleagues, contributes to service quality and development, and provides strong evidence of sustained impact.</Text>
                                            <Text size="sm">Assessment should be based on evidence from the review discussion, objectives, supervision, training, feedback, documentation and observed practice.</Text>
                                        </Stack>
                                    </>
                                ) : (
                                    <>
                                <Select label="Recommended rating" mb="md" data={[
                                    { value: 'LEVEL 1', label: 'LEVEL 1 Exceeded Expectations' },
                                    { value: 'LEVEL 2', label: 'LEVEL 2 Consistently Achieved Objectives' },
                                    { value: 'LEVEL 3', label: 'LEVEL 3 Met Expectations' },
                                    { value: 'LEVEL 4', label: 'LEVEL 4 Not Acceptable' },
                                ]} value={form3Data.rating} onChange={v => setForm3Data(p => ({ ...p, rating: v || '' }))} />
                                <Stack gap={6}>
                                    <Text size="sm"><b>Level 1 = Exceeded Expectations.</b> Achievements consistently exceeded expectations and objectives or requirements.</Text>
                                    <Text size="sm"><b>Level 2 = Consistently Achieved Objectives.</b> Achievements consistently met most objectives or requirements.</Text>
                                    <Text size="sm"><b>Level 3 = Met Expectations.</b> In some areas, achievements may have met work expectations, while in others, they may have fallen short; however, overall performance is acceptable. With improvements in designated areas of the development plan, this employee should perform at a more satisfactory achievement level.</Text>
                                    <Text size="sm"><b>Level 4 = Not Acceptable.</b> Achievements consistently fell below objectives or requirements. A Performance Improvement Plan should be put in place, and if no improvement is shown within the agreed timescales, disciplinary action should be considered.</Text>
                                </Stack>
                                    </>
                                )}
                            </Box>
                        </Paper>
                        <Group justify="flex-end" mt="xl">
                            <Button variant="default" onClick={() => { setForm3Modal(false); setIsViewMode(false); setEditingAppraisalFormId(null); }}>Cancel</Button>
                            <Button loading={reviewFormLoading} style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)' }} onClick={async () => {
                                if (!form3Data.staffName || !form3Data.date) {
                                    notifications.show({ title: 'Validation', message: 'Staff name and date are required', color: 'red' });
                                    return;
                                }
                                setReviewFormLoading(true);
                                try {
                                    const token = localStorage.getItem('token');
                                    const targetUserId = profile?.user?.id || profile?.id || id;
                                    const payload = {
                                        formType: 'appraisal',
                                        formSubType: reviewFormSubType === 'Appraisal Form 4' ? 'Appraisal Form 4' : 'Appraisal Form 3',
                                        staffName: form3Data.staffName,
                                        dateOfReview: form3Data.date,
                                        documentationComments: JSON.stringify({ type: 'appraisalForm3', data: form3Data }),
                                        careStaffSignature: form3Data.employeeSignature || null,
                                        careStaffDate: form3Data.employeeDate || null,
                                        reviewerSignature: form3Data.appraiserSignature || null,
                                        reviewerDate: form3Data.appraiserDate || null,
                                    };
                                    if (editingAppraisalFormId) {
                                        await axios.put(`/api/v1/staff/review-forms/${editingAppraisalFormId}`, payload, { headers: { Authorization: `Bearer ${token}` } });
                                    } else {
                                        await axios.post(`/api/v1/staff/${targetUserId}/review-forms`, payload, { headers: { Authorization: `Bearer ${token}` } });
                                    }
                                    const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, { headers: { Authorization: `Bearer ${token}` } });
                                    setReviewForms(reviewFormsRes.data);
                                    notifications.show({ title: 'Saved', message: 'Appraisal form 3 saved', color: '#267FBA' });
                                    setForm3Modal(false);
                                    setEditingAppraisalFormId(null);
                                } catch (error: any) {
                                    notifications.show({ title: 'Error', message: error.response?.data?.message || 'Failed to save form', color: 'red' });
                                } finally {
                                    setReviewFormLoading(false);
                                }
                            }}>Save</Button>
                        </Group>
                    </Box>
            </Modal>

            {/* ═══════ 1st / 2nd Year Appraisal Form Modal ═══════ */}
            <Modal
                opened={firstYearAppraisalModal}
                onClose={() => {
                    setFirstYearAppraisalModal(false);
                    setIsViewMode(false);
                    setEditingAppraisalFormId(null);
                }}
                title={null}
                fullScreen
                radius={0}
                transitionProps={{ transition: 'fade', duration: 200 }}
                styles={fullScreenFormModalStyles}
            >
                    <Box
                        style={{
                            position: 'sticky',
                            top: 0,
                            zIndex: 100,
                            background: 'white',
                            borderBottom: '1px solid #e9ecef',
                            padding: '12px 20px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 16,
                        }}
                    >
                        <Text fw={700} size="lg">
                            {reviewFormSubType === 'Second Year Appraisal'
                                ? 'Annual Appraisal Performance Form 2'
                                : 'Annual Appraisal Performance Form 1'}
                        </Text>
                        <ActionIcon
                            variant="subtle"
                            color="gray"
                            size="lg"
                            onClick={() => {
                                setFirstYearAppraisalModal(false);
                                setIsViewMode(false);
                                setEditingAppraisalFormId(null);
                            }}
                        >
                            <X size={20} />
                        </ActionIcon>
                    </Box>
                    <Box p="xl" pb={60}>
                        {/* ── Branded header ── */}
                        <Paper p={0} radius="lg" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                            <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '22px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Box>
                                    <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                    <Text size="lg" fw={800} c="white" mt={4}>
                                        {reviewFormSubType === 'Second Year Appraisal' ? 'Preparation for Appraisal Year 2024-25' : 'Preparation for Appraisal'}
                                    </Text>
                                    <Text size="sm" c="rgba(255,255,255,0.8)" mt={2}>{reviewFormSubType}</Text>
                                </Box>
                                <img src="/assets/logo.png" alt="Logo" style={{ height: 55, borderRadius: '50%', background: 'white', padding: '4px' }} />
                            </Box>

                            <Box p="xl">
                                <Text size="sm" c="dimmed" mb="md" style={{ fontStyle: 'italic' }}>
                                    This section is to be completed by the Appraisee prior to the appraisal interview.
                                </Text>
                                <Text size="sm" mb="md">
                                    Appraisal is intended to allow the employer and appraisee to regularly discuss the employer’s requirements of employees, as dictated by the Business Plan of Lets Care All, for the employer to clearly identify and communicate the individual employee’s part in achieving the objectives of the business, and the support which the employee needs to be able to respond positively to that need. It is recommended that this form is used to help you think about the job which you do prior to your interview, of which the date and time is below.
                                </Text>

                                {/* ── Name / Job title / Date ── */}
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Name" required value={firstYearAppraisalData.appraiseeName}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiseeName: e.target.value }))} />
                                    <TextInput label="Job Title" value={firstYearAppraisalData.appraiseeJobTitle}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiseeJobTitle: e.target.value }))} />
                                </SimpleGrid>
                                <TextInput label="Date" type="date" mb="md" value={firstYearAppraisalData.appraisalDate}
                                    readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraisalDate: e.target.value }))} />

                                {/* ── Key responsibilities ── */}
                                <Textarea label="Describe your understanding of your key responsibilities and duties: Care Worker/ Care Staff roles and responsibilities:" minRows={3} mb="md"
                                    value={firstYearAppraisalData.keyResponsibilities} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, keyResponsibilities: e.target.value }))} />

                                {reviewFormSubType === 'Second Year Appraisal' ? (
                                    <Textarea label="How well did you perform in achieving the goals set for you during your last performance appraisal?" minRows={3} mb="md"
                                        value={firstYearAppraisalData.partsDoneWell} readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, partsDoneWell: e.target.value }))} />
                                ) : (
                                    <Textarea label="Which parts of the job do you feel you do well?" minRows={3} mb="md"
                                        value={firstYearAppraisalData.partsDoneWell} readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, partsDoneWell: e.target.value }))} />
                                )}

                                {/* ── Objectives table ── */}
                                <Text fw={700} size="sm" mb="xs" mt="lg" c="#139639">
                                    List the objectives you set out to achieve in the past 12 months (or the period covered by this appraisal) with the measures or standards agreed. Score: 1 = Poor, 2 = Adequate, 3 = Satisfactory, 4 = Good, 5 = Excellent.
                                </Text>
                                {(firstYearAppraisalData.objectives || []).map((obj, idx) => (
                                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} key={idx} mb="xs">
                                        <Textarea placeholder="Objective" value={obj.objective} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.objectives];
                                                updated[idx] = { ...updated[idx], objective: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, objectives: updated }));
                                            }} />
                                        <Textarea placeholder="Measure/Standard" value={obj.measure} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.objectives];
                                                updated[idx] = { ...updated[idx], measure: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, objectives: updated }));
                                            }} />
                                        <Select placeholder="Score" data={['1','2','3','4','5']} value={obj.score} readOnly={isViewMode && !isAdmin}
                                            onChange={v => {
                                                const updated = [...firstYearAppraisalData.objectives];
                                                updated[idx] = { ...updated[idx], score: v || '' };
                                                setFirstYearAppraisalData(p => ({ ...p, objectives: updated }));
                                            }} />
                                    </SimpleGrid>
                                ))}
                                {!(isViewMode && !isAdmin) && (
                                    <Button variant="light" size="xs" mb="md"
                                        onClick={() => setFirstYearAppraisalData(p => ({
                                            ...p,
                                            objectives: [...p.objectives, { objective: '', measure: '', score: '' }]
                                        }))}>+ Add Objective</Button>
                                )}

                                {/* ── Capability scores table ── */}
                                <Text fw={700} size="sm" mb="xs" mt="lg" c="#139639">
                                    Score your own capability (1=Poor, 2=Adequate, 3=Satisfactory, 4=Good, 5=Excellent)
                                </Text>
                                <Paper withBorder p="sm" mb="md" radius="md">
                                    {['Customer/ Clients Relations','Time Management','Reporting and Administration',
                                      'Communication Skills','Delegation Skills','IT/Equipment/Machinery Skills',
                                      'Ability to reflect on own performance','Problem-solving and decision making',
                                      'Team working and developing others','Energy, determination and work rate',
                                      'Professional Development','Steadiness under pressure',
                                      'Adaptability, flexibility and mobility','Personal appearance and image',
                                      'Clinical Skills','Personal Care','Emotional Support','Cultural Competence',
                                      'Safety and Infection Control','Documentation and Record Keeping',
                                      'Ethical Practice','Care Planning and Coordination','Reliability and Punctuality'
                                    ].map(area => (
                                        <Group key={area} mb={6} justify="space-between" wrap="wrap" align="flex-start">
                                            <Text size="xs" fw={500} style={{ flex: 1, minWidth: 140 }}>{area}</Text>
                                            <Select w={80} size="xs" data={['1','2','3','4','5']}
                                                value={firstYearAppraisalData.capabilityScores?.[area]?.score || ''}
                                                readOnly={isViewMode && !isAdmin}
                                                onChange={v => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    capabilityScores: { ...p.capabilityScores, [area]: { ...p.capabilityScores?.[area], score: v || '' } }
                                                }))} />
                                            <Textarea w={200} size="xs" placeholder="Notes"
                                                value={firstYearAppraisalData.capabilityScores?.[area]?.notes || ''}
                                                readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                                onChange={e => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    capabilityScores: { ...p.capabilityScores, [area]: { ...p.capabilityScores?.[area], notes: e.target.value } }
                                                }))} />
                                        </Group>
                                    ))}
                                </Paper>

                                {/* ── New role capabilities ── */}
                                <Textarea label="New role requirements: (specify)" mb="xs"
                                    value={firstYearAppraisalData.newRoleRequirements} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, newRoleRequirements: e.target.value }))} />
                                <Paper withBorder p="sm" mb="md" radius="md">
                                    <Text fw={600} size="xs" mb="xs" c="#267FBA">New role requirements capabilities</Text>
                                    {['Leadership and Management','Care Planning and Coordination',
                                      'Problem Solving and Decision-Making','Resource Management',
                                      'Teamwork and Collaboration','Knowledge and Competence',
                                      'Supervision and Management'
                                    ].map(area => (
                                        <Group key={area} mb={6} justify="space-between" wrap="wrap" align="flex-start">
                                            <Text size="xs" fw={500} style={{ flex: 1, minWidth: 140 }}>{area}</Text>
                                            <Select w={80} size="xs" data={['1','2','3','4','5']}
                                                value={firstYearAppraisalData.newRoleCapabilities?.[area]?.score || ''}
                                                readOnly={isViewMode && !isAdmin}
                                                onChange={v => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    newRoleCapabilities: { ...p.newRoleCapabilities, [area]: { ...p.newRoleCapabilities?.[area], score: v || '' } }
                                                }))} />
                                            <Textarea w={200} size="xs" placeholder="Notes"
                                                value={firstYearAppraisalData.newRoleCapabilities?.[area]?.notes || ''}
                                                readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                                onChange={e => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    newRoleCapabilities: { ...p.newRoleCapabilities, [area]: { ...p.newRoleCapabilities?.[area], notes: e.target.value } }
                                                }))} />
                                        </Group>
                                    ))}
                                </Paper>

                                {reviewFormSubType === 'Second Year Appraisal' ? (
                                    <>
                                        <Textarea label="Do you have a clear understanding of the aims and objectives of your job role? What aspects of your work over the past year have been successful, and what factors have contributed to that success?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.difficulties} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, difficulties: e.target.value }))} />
                                        <Textarea label="What skills have you developed since your last appraisal? Are there any skills you want to develop going further?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.supportFromManager} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, supportFromManager: e.target.value }))} />
                                        <Textarea label="How do you view your responsibilities regarding compliance with legal requirements, policies, and care regulations, and have there been any changes in your circumstances since your last DBS check that could impact its status?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.complianceResponsibilities} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, complianceResponsibilities: e.target.value }))} />
                                        <Textarea label="Do you feel that you receive adequate feedback from the organisation? How frequent feedback do you prefer?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.relationshipWithManagers} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, relationshipWithManagers: e.target.value }))} />
                                        <Textarea label="What training have you undertaken, and how has it impacted your work? What additional training would benefit you?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.trainingNeeded} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, trainingNeeded: e.target.value }))} />
                                        <Textarea label="How would you rate your communication within the team? How have you contributed to team collaboration?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.relationshipWithCoworkers} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, relationshipWithCoworkers: e.target.value }))} />
                                        <Textarea label="What goal would you like to achieve by your next appraisal? How will these goals benefit your job role?" minRows={3} mb="md"
                                            value={firstYearAppraisalData.careerGoals2Years} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, careerGoals2Years: e.target.value }))} />
                                        <Textarea label="Are there any other points you would like to raise with your appraiser?" minRows={2} mb="md"
                                            value={firstYearAppraisalData.otherPoints} readOnly={isViewMode && !isAdmin}
                                            onChange={e => setFirstYearAppraisalData(p => ({ ...p, otherPoints: e.target.value }))} />
                                    </>
                                ) : (
                                    <>
                                <Textarea label="Which parts of your job do you have difficulties with, and are there any obstacles which cause you particular problems?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.difficulties} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, difficulties: e.target.value }))} />
                                <Textarea label="In particular, do you consider that you have been adequately supported by your line manager in carrying out your objectives as set out in your Job Description, and agreed at your last appraisal?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.supportFromManager} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, supportFromManager: e.target.value }))} />
                                <Textarea label="What further training (if any) do you feel you need in order to do your job? What further support, (if any), do you feel you need?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.trainingNeeded} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, trainingNeeded: e.target.value }))} />
                                <Textarea label="What further support do you feel you need?" minRows={2} mb="md"
                                    value={firstYearAppraisalData.supportNeeded} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, supportNeeded: e.target.value }))} />
                                <Textarea label="Describe how you feel about your responsibilities for compliance with legal requirements, i.e. Policies and procedures, Health and Care Regulations. Also confirm that since receiving your last DBS certificate at the start of your employment with Lets Care All Ltd, there have been no changes in your circumstances that could affect its status." minRows={3} mb="md"
                                    value={firstYearAppraisalData.complianceResponsibilities} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, complianceResponsibilities: e.target.value }))} />
                                <Textarea label="How do you feel you are regarded by managers, and in particular, your line manager? Do you have any issues with the relationships which affect your performance and which may be assisted by training or coaching?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.relationshipWithManagers} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, relationshipWithManagers: e.target.value }))} />
                                <Textarea label="How do you feel about your relationship with your co-workers? Is there any support, training, or coaching you feel you need to improve relationships, productivity, and compliance?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.relationshipWithCoworkers} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, relationshipWithCoworkers: e.target.value }))} />
                                <Textarea label="What work position would you like to occupy in two years’ time?" minRows={2} mb="md"
                                    value={firstYearAppraisalData.careerGoals2Years} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, careerGoals2Years: e.target.value }))} />
                                <Textarea label="What work position would you like to occupy in five years’ time? Is there anything Lets Care Ltd can do to help you achieve that ambition?" minRows={2} mb="md"
                                    value={firstYearAppraisalData.careerGoals5Years} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, careerGoals5Years: e.target.value }))} />
                                <Textarea label="Are there any other points you would like to raise with your appraiser?" minRows={2} mb="md"
                                    value={firstYearAppraisalData.otherPoints} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, otherPoints: e.target.value }))} />
                                    </>
                                )}

                                <Box mt="xl">
                                    <Text fw={700} size="sm" mb={4} c="dimmed">
                                        Comments from the reviewer:
                                    </Text>
                                    <Textarea
                                        placeholder="e.g. She is progressing well..."
                                        value={firstYearAppraisalData.reviewerComments1 || ''}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={(e) => setFirstYearAppraisalData(prev => ({
                                            ...prev, reviewerComments1: e.target.value
                                        }))} minRows={3}
                                        radius="md"
                                    />
                                </Box>
                            </Box>
                        </Paper>

                        {/* ═══════ Performance Appraisal Form (Appraiser Section) ═══════ */}
                        <Paper p={0} radius="lg" withBorder mt="xl" style={{ border: '3px solid #139639', overflow: 'hidden' }}>
                            <Box style={{ background: 'linear-gradient(135deg, #267FBA 0%, #139639 100%)', padding: '22px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Box>
                                    <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                    <Text size="lg" fw={800} c="white" mt={4}>Performance Appraisal Form</Text>
                                    <Text size="sm" c="rgba(255,255,255,0.8)" mt={2}>This section is to be completed by the Appraiser prior to the appraisal interview.</Text>
                                </Box>
                                <img src="/assets/logo.png" alt="Logo" style={{ height: 55, borderRadius: '50%', background: 'white', padding: '4px' }} />
                            </Box>

                            <Box p="xl">
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Name of Appraisee" value={firstYearAppraisalData.appraiseeName}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiseeName: e.target.value }))} />
                                    <TextInput label="Job Title" value={firstYearAppraisalData.appraiseeJobTitle}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiseeJobTitle: e.target.value }))} />
                                </SimpleGrid>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Length of time in current position" value={firstYearAppraisalData.lengthInPosition}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, lengthInPosition: e.target.value }))} />
                                    <TextInput label="Employer/Supervisor/Appraiser Name" value={firstYearAppraisalData.appraiserName}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiserName: e.target.value }))} />
                                </SimpleGrid>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <TextInput label="Appraiser Job Title" value={firstYearAppraisalData.appraiserJobTitle}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiserJobTitle: e.target.value }))} />
                                    <TextInput label="Date" type="date" value={firstYearAppraisalData.appraiserDate}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiserDate: e.target.value }))} />
                                </SimpleGrid>

                                <Textarea label="Current Business Needs set out the current priorities as identified in the business plan and highlight those that the Appraisee can make a contribution towards achieving." minRows={3} mb="md"
                                    value={firstYearAppraisalData.currentBusinessNeeds} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, currentBusinessNeeds: e.target.value }))} />
                                <Textarea label="Record of gathered information relevant to the appraisal" minRows={3} mb="md"
                                    value={firstYearAppraisalData.gatheredInformation} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, gatheredInformation: e.target.value }))} />
                                <Textarea label="Current Performance key strengths" minRows={3} mb="md"
                                    value={firstYearAppraisalData.currentPerformanceStrengths} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, currentPerformanceStrengths: e.target.value }))} />

                                {/* ── Appraiser Objectives ── */}
                                <Text fw={700} size="sm" mb="xs" mt="lg" c="#139639">
                                    Objectives agreed (Objective / Measure / Score 1-5 / Comment)
                                </Text>
                                {(firstYearAppraisalData.appraiserObjectives || []).map((obj, idx) => (
                                    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} key={idx} mb="xs">
                                        <Textarea placeholder="Objective" value={obj.objective} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.appraiserObjectives];
                                                updated[idx] = { ...updated[idx], objective: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, appraiserObjectives: updated }));
                                            }} />
                                        <Textarea placeholder="Measure" value={obj.measure} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.appraiserObjectives];
                                                updated[idx] = { ...updated[idx], measure: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, appraiserObjectives: updated }));
                                            }} />
                                        <Select placeholder="Score" data={['1','2','3','4','5']} value={obj.score} readOnly={isViewMode && !isAdmin}
                                            onChange={v => {
                                                const updated = [...firstYearAppraisalData.appraiserObjectives];
                                                updated[idx] = { ...updated[idx], score: v || '' };
                                                setFirstYearAppraisalData(p => ({ ...p, appraiserObjectives: updated }));
                                            }} />
                                        <Textarea placeholder="Comment" value={obj.comment} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.appraiserObjectives];
                                                updated[idx] = { ...updated[idx], comment: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, appraiserObjectives: updated }));
                                            }} />
                                    </SimpleGrid>
                                ))}
                                {!(isViewMode && !isAdmin) && (
                                    <Button variant="light" size="xs" mb="md"
                                        onClick={() => setFirstYearAppraisalData(p => ({
                                            ...p,
                                            appraiserObjectives: [...p.appraiserObjectives, { objective: '', measure: '', score: '', comment: '' }]
                                        }))}>+ Add Objective</Button>
                                )}

                                {/* ── Appraiser capability scores ── */}
                                <Text fw={700} size="sm" mb="xs" mt="lg" c="#139639">
                                    Score the appraisee's capability (1=Poor … 5=Excellent)
                                </Text>
                                <Paper withBorder p="sm" mb="md" radius="md">
                                    {['Customer/ Clients Relations','Time Management','Reporting and Administration',
                                      'Communication Skills','Delegation Skills','IT/Equipment/Machinery Skills',
                                      'Ability to reflect on own performance','Problem-solving and decision making',
                                      'Team working and developing others','Energy, determination and work rate',
                                      'Professional Development','Steadiness under pressure',
                                      'Adaptability, flexibility and mobility','Personal appearance and image',
                                      'Clinical Skills','Personal Care','Emotional Support','Cultural Competence',
                                      'Safety and Infection Control','Documentation and Record Keeping',
                                      'Ethical Practice','Care Planning and Coordination','Reliability and Punctuality'
                                    ].map(area => (
                                        <Group key={area} mb={6} justify="space-between" wrap="wrap" align="flex-start">
                                            <Text size="xs" fw={500} style={{ flex: 1, minWidth: 140 }}>{area}</Text>
                                            <Select w={80} size="xs" data={['1','2','3','4','5']}
                                                value={firstYearAppraisalData.appraiserCapabilityScores?.[area]?.score || ''}
                                                readOnly={isViewMode && !isAdmin}
                                                onChange={v => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    appraiserCapabilityScores: { ...p.appraiserCapabilityScores, [area]: { ...p.appraiserCapabilityScores?.[area], score: v || '' } }
                                                }))} />
                                            <Textarea w={200} size="xs" placeholder="Notes"
                                                value={firstYearAppraisalData.appraiserCapabilityScores?.[area]?.notes || ''}
                                                readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                                onChange={e => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    appraiserCapabilityScores: { ...p.appraiserCapabilityScores, [area]: { ...p.appraiserCapabilityScores?.[area], notes: e.target.value } }
                                                }))} />
                                        </Group>
                                    ))}
                                </Paper>

                                {/* ── Appraiser new role capabilities ── */}
                                <Textarea label="New role requirements: (specify)" mb="xs"
                                    value={firstYearAppraisalData.newRoleRequirements} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, newRoleRequirements: e.target.value }))} />
                                <Paper withBorder p="sm" mb="md" radius="md">
                                    <Text fw={600} size="xs" mb="xs" c="#267FBA">New role requirements capabilities</Text>
                                    {['Leadership and Management','Care Planning and Coordination',
                                      'Problem Solving and Decision-Making','Resource Management',
                                      'Teamwork and Collaboration','Knowledge and Competence',
                                      'Supervision and Management'
                                    ].map(area => (
                                        <Group key={area} mb={6} justify="space-between" wrap="wrap" align="flex-start">
                                            <Text size="xs" fw={500} style={{ flex: 1, minWidth: 140 }}>{area}</Text>
                                            <Select w={80} size="xs" data={['1','2','3','4','5']}
                                                value={firstYearAppraisalData.appraiserNewRoleCapabilities?.[area]?.score || ''}
                                                readOnly={isViewMode && !isAdmin}
                                                onChange={v => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    appraiserNewRoleCapabilities: { ...p.appraiserNewRoleCapabilities, [area]: { ...p.appraiserNewRoleCapabilities?.[area], score: v || '' } }
                                                }))} />
                                            <Textarea w={200} size="xs" placeholder="Notes"
                                                value={firstYearAppraisalData.appraiserNewRoleCapabilities?.[area]?.notes || ''}
                                                readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                                onChange={e => setFirstYearAppraisalData(p => ({
                                                    ...p,
                                                    appraiserNewRoleCapabilities: { ...p.appraiserNewRoleCapabilities, [area]: { ...p.appraiserNewRoleCapabilities?.[area], notes: e.target.value } }
                                                }))} />
                                        </Group>
                                    ))}
                                </Paper>

                                {/* ── Improvement / Development / Training ── */}
                                <Textarea label="How the Appraisee can improve?" minRows={3} mb="md"
                                    value={firstYearAppraisalData.improvementDetails} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, improvementDetails: e.target.value }))} />
                                <Textarea label="Development and Training" minRows={3} mb="md"
                                    value={firstYearAppraisalData.developmentTraining} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, developmentTraining: e.target.value }))} />

                                <Text fw={700} size="sm" mb="xs" c="#139639">Training Sessions</Text>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="xs">
                                    <Textarea label="1. Training session on" value={firstYearAppraisalData.training1} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training1: e.target.value }))} />
                                    <Textarea label="How will this be achieved?" value={firstYearAppraisalData.training1How} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training1How: e.target.value }))} />
                                </SimpleGrid>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="xs">
                                    <Textarea label="2. Training session on" value={firstYearAppraisalData.training2} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training2: e.target.value }))} />
                                    <Textarea label="How will this be achieved?" value={firstYearAppraisalData.training2How} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training2How: e.target.value }))} />
                                </SimpleGrid>
                                <SimpleGrid cols={{ base: 1, sm: 2 }} mb="md">
                                    <Textarea label="3. Training session on" value={firstYearAppraisalData.training3} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training3: e.target.value }))} />
                                    <Textarea label="How will this be achieved?" value={firstYearAppraisalData.training3How} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, training3How: e.target.value }))} />
                                </SimpleGrid>

                                <Textarea label="Job Description changes/amendments" minRows={2} mb="md"
                                    value={firstYearAppraisalData.jobDescriptionChanges} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, jobDescriptionChanges: e.target.value }))} />
                                <Textarea label="Interview Notes" minRows={4} mb="md"
                                    value={firstYearAppraisalData.interviewNotes} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, interviewNotes: e.target.value }))} />
                                <Textarea label="Appraisee's comments" minRows={3} mb="md"
                                    value={firstYearAppraisalData.appraiseeComments} readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, appraiseeComments: e.target.value }))} />

                                <Box mt="xl" mb="md">
                                    <Text fw={700} size="sm" mb={4} c="dimmed">
                                        Comments from the reviewer:
                                    </Text>
                                    <Textarea
                                        placeholder="e.g. She is progressing well..."
                                        value={firstYearAppraisalData.reviewerComments2 || ''}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={(e) => setFirstYearAppraisalData(prev => ({
                                            ...prev, reviewerComments2: e.target.value
                                        }))} minRows={3}
                                        radius="md"
                                    />
                                </Box>

                                {/* ── Signatures ── */}
                                <Box style={{ borderTop: '2px solid #267FBA' }} pt="lg" mt="lg">
                                    <Text fw={700} size="sm" mb="xs" ta="center" c="dimmed" style={{ fontStyle: 'italic' }}>
                                        I hereby confirm that this is a fair and accurate representation of the appraisal discussion.
                                    </Text>
                                    <SimpleGrid cols={{ base: 1, sm: 2 }} mt="md">
                                        <Paper withBorder p="md" radius="md" style={{ borderColor: '#267FBA', background: !isAdmin ? '#f0fff4' : 'white' }}>
                                            <Text fw={700} size="sm" c="#267FBA" mb="xs">Signature (Appraisee)</Text>
                                            {!isAdmin ? (
                                                <ElectronicSignatureField
                                                    value={firstYearAppraisalData.appraiseeSignature}
                                                    onChange={(name) => {
                                                        const today = new Date().toISOString().split('T')[0];
                                                        setFirstYearAppraisalData(p => ({
                                                            ...p,
                                                            appraiseeSignature: name,
                                                            signatureDate: p.signatureDate || today,
                                                        }));
                                                    }}
                                                    onBlur={async (name) => {
                                                        const trimmed = name.trim();
                                                        if (!trimmed || isDrawnSignature(name)) return;
                                                        const today = firstYearAppraisalData.signatureDate || new Date().toISOString().split('T')[0];
                                                        try {
                                                            const token = localStorage.getItem('token');
                                                            await axios.put(
                                                                `/api/v1/staff/review-forms/${editingAppraisalFormId}`,
                                                                { careStaffSignature: trimmed, careStaffDate: today },
                                                                { headers: { Authorization: `Bearer ${token}` } }
                                                            );
                                                            notifications.show({ title: 'Signed', message: 'Your signature has been saved.', color: '#267FBA' });
                                                            const targetUserId = profile?.user?.id || profile?.id || id;
                                                            const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, { headers: { Authorization: `Bearer ${token}` } });
                                                            setReviewForms(reviewFormsRes.data);
                                                        } catch (err) {
                                                            notifications.show({ title: 'Error', message: 'Failed to save signature.', color: 'red' });
                                                        }
                                                    }}
                                                />
                                            ) : (
                                                <ElectronicSignatureField
                                                    value={firstYearAppraisalData.appraiseeSignature}
                                                    onChange={(name) => {
                                                        const today = new Date().toISOString().split('T')[0];
                                                        setFirstYearAppraisalData(p => ({
                                                            ...p,
                                                            appraiseeSignature: name,
                                                            signatureDate: p.signatureDate || today,
                                                        }));
                                                    }}
                                                />
                                            )}
                                        </Paper>
                                        <Paper withBorder p="md" radius="md" style={{ borderColor: '#139639' }}>
                                            <Text fw={700} size="sm" c="#139639" mb="xs">Signature (Appraiser)</Text>
                                            {isAdmin ? (
                                                <ElectronicSignatureField
                                                    value={firstYearAppraisalData.appraiserSignature}
                                                    onChange={(name) => setFirstYearAppraisalData(p => ({ ...p, appraiserSignature: name }))}
                                                />
                                            ) : (
                                                <>
                                                    {firstYearAppraisalData.appraiserSignature ? (
                                                        <ElectronicSignatureField value={firstYearAppraisalData.appraiserSignature} readOnly />
                                                    ) : (
                                                        <Paper withBorder p="md" style={{ textAlign: 'center', minHeight: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}>
                                                            <Text size="sm" c="dimmed">Awaiting appraiser signature</Text>
                                                        </Paper>
                                                    )}
                                                </>
                                            )}
                                        </Paper>
                                    </SimpleGrid>
                                    <TextInput label="Date" type="date" mt="md"
                                        value={firstYearAppraisalData.signatureDate} readOnly={isViewMode && !isAdmin}
                                        onChange={e => setFirstYearAppraisalData(p => ({ ...p, signatureDate: e.target.value }))} />
                                </Box>
                            </Box>
                        </Paper>

                        {/* ═══════ Action Plan Section ═══════ */}
                        <Paper p={0} radius="lg" withBorder mt="xl" style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                            <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '18px 28px' }}>
                                <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                <Text size="lg" fw={800} c="white" mt={4}>Action Plan</Text>
                            </Box>
                            <Box p="xl">
                                <Text size="sm" c="dimmed" mb="md">Agree a plan for the forthcoming year. A timescale of action and results to be achieved should be agreed where appropriate.</Text>
                                <TextInput label="Name" mb="md" value={firstYearAppraisalData.actionPlanName}
                                    readOnly={isViewMode && !isAdmin}
                                    onChange={e => setFirstYearAppraisalData(p => ({ ...p, actionPlanName: e.target.value }))} />

                                {(firstYearAppraisalData.actionPlanItems || []).map((item, idx) => (
                                    <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} key={idx} mb="xs">
                                        <Textarea placeholder="Key Areas Discussed" value={item.keyArea} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.actionPlanItems];
                                                updated[idx] = { ...updated[idx], keyArea: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, actionPlanItems: updated }));
                                            }} />
                                        <Textarea placeholder="Action Plan to Follow" value={item.actionPlan} readOnly={isViewMode && !isAdmin} minRows={3} styles={appraisalWrapTextareaStyles} radius="md"
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.actionPlanItems];
                                                updated[idx] = { ...updated[idx], actionPlan: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, actionPlanItems: updated }));
                                            }} />
                                        <TextInput placeholder="Target Date" value={item.targetDate} readOnly={isViewMode && !isAdmin}
                                            onChange={e => {
                                                const updated = [...firstYearAppraisalData.actionPlanItems];
                                                updated[idx] = { ...updated[idx], targetDate: e.target.value };
                                                setFirstYearAppraisalData(p => ({ ...p, actionPlanItems: updated }));
                                            }} />
                                    </SimpleGrid>
                                ))}
                                {!(isViewMode && !isAdmin) && (
                                    <Button variant="light" size="xs" mb="md"
                                        onClick={() => setFirstYearAppraisalData(p => ({
                                            ...p,
                                            actionPlanItems: [...p.actionPlanItems, { keyArea: '', actionPlan: '', targetDate: '' }]
                                        }))}>+ Add Row</Button>
                                )}

                                <Box mt="xl">
                                    <Text fw={700} size="sm" mb={4} c="dimmed">
                                        Comments from the reviewer:
                                    </Text>
                                    <Textarea
                                        placeholder="e.g. She is progressing well..."
                                        value={firstYearAppraisalData.reviewerComments3 || ''}
                                        readOnly={isViewMode && !isAdmin}
                                        onChange={(e) => setFirstYearAppraisalData(prev => ({
                                            ...prev, reviewerComments3: e.target.value
                                        }))} minRows={3}
                                        radius="md"
                                    />
                                </Box>
                            </Box>
                        </Paper>

                        {/* ── Close / Save buttons ── */}
                        <Group justify="flex-end" mt="xl">
                            <Button variant="default" onClick={() => {
                                setFirstYearAppraisalModal(false);
                                setIsViewMode(false);
                                setEditingAppraisalFormId(null);
                            }}>
                                {isViewMode && !isAdmin ? 'Close' : 'Cancel'}
                            </Button>
                            {(isAdmin || (!isAdmin && isViewMode)) && (
                                <Button
                                    loading={reviewFormLoading}
                                    style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)' }}
                                    onClick={async () => {
                                        setReviewFormLoading(true);
                                        try {
                                            const token = localStorage.getItem('token');
                                            const targetUserId = profile?.user?.id || profile?.id || id;

                                            const appraisalPayload = {
                                                formType: 'appraisal',
                                                formSubType: reviewFormSubType,
                                                staffName: firstYearAppraisalData.appraiseeName,
                                                startDate: null,
                                                dateOfReview: firstYearAppraisalData.appraisalDate || new Date().toISOString().split('T')[0],
                                                documentationComments: JSON.stringify({
                                                    type: 'firstYearAppraisal',
                                                    data: firstYearAppraisalData
                                                }),
                                                careStaffSignature: firstYearAppraisalData.appraiseeSignature || null,
                                                careStaffDate: firstYearAppraisalData.signatureDate || null,
                                                reviewerSignature: firstYearAppraisalData.appraiserSignature || null,
                                                reviewerDate: firstYearAppraisalData.signatureDate || null,
                                            };

                                            if (editingAppraisalFormId) {
                                                await axios.put(
                                                    `/api/v1/staff/review-forms/${editingAppraisalFormId}`,
                                                    appraisalPayload,
                                                    { headers: { Authorization: `Bearer ${token}` } }
                                                );
                                                notifications.show({ title: 'Updated', message: 'Appraisal form updated successfully', color: '#267FBA' });
                                            } else {
                                                await axios.post(
                                                    `/api/v1/staff/${targetUserId}/review-forms`,
                                                    appraisalPayload,
                                                    { headers: { Authorization: `Bearer ${token}` } }
                                                );
                                                notifications.show({ title: 'Saved', message: 'Appraisal form saved successfully', color: '#267FBA' });
                                            }

                                            // Refresh
                                            const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                                                headers: { Authorization: `Bearer ${token}` }
                                            });
                                            setReviewForms(reviewFormsRes.data);
                                            setFirstYearAppraisalModal(false);
                                            setIsViewMode(false);
                                            setEditingAppraisalFormId(null);
                                        } catch (error: any) {
                                            console.error('Failed to save appraisal', error);
                                            let errorMessage = 'Failed to save appraisal form';
                                            if (error.response?.status === 401) {
                                                errorMessage = 'Session expired. Please login again.';
                                                localStorage.removeItem('token');
                                                localStorage.removeItem('role');
                                                setTimeout(() => { window.location.href = '/login'; }, 1500);
                                            } else if (error.response?.status === 403) {
                                                errorMessage = 'You do not have permission.';
                                            } else if (error.response?.data?.message) {
                                                errorMessage = error.response.data.message;
                                            }
                                            notifications.show({ title: 'Error', message: errorMessage, color: 'red' });
                                        } finally {
                                            setReviewFormLoading(false);
                                        }
                                    }}
                                >
                                    {isViewMode && !isAdmin ? 'Save Signature' : 'Save Appraisal'}
                                </Button>
                            )}
                        </Group>
                    </Box>
            </Modal>

            {/* Review/Appraisal/Supervision Form Modal */}
            <Modal
                opened={reviewFormModal}
                onClose={() => {
                    setReviewFormModal(false);
                    setIsViewMode(false);
                    setEditingReviewFormId(null);
                }}
                title={
                    reviewFormType === 'review' || reviewFormType === 'supervision' ? null : (
                    isViewMode ? (
                        <Group gap="md">
                            <ThemeIcon variant="gradient" gradient={{ from: '#139639', to: '#267FBA', deg: 90 }} size="lg" radius="md">
                                <FileText size={20} />
                            </ThemeIcon>
                            <Box>
                                <Title order={3} size={20} fw={800} c="brandBlue.9">
                                    {`${reviewFormSubType}`}
                                </Title>
                                <Text size="sm" c="dimmed" fw={600}>Lets Care All</Text>
                            </Box>
                        </Group>
                    ) : (
                        `${reviewFormSubType}`
                    )
                    )
                }
                {...(reviewFormType === 'appraisal' ? { size: 'xl' as const } : {})}
                fullScreen={reviewFormType === 'review' || reviewFormType === 'supervision'}
                centered={reviewFormType === 'appraisal'}
                radius={reviewFormType === 'review' || reviewFormType === 'supervision' ? 0 : 'md'}
                transitionProps={reviewFormType === 'review' || reviewFormType === 'supervision' ? { transition: 'fade', duration: 200 } : undefined}
                styles={
                    reviewFormType === 'review' || reviewFormType === 'supervision'
                        ? fullScreenFormModalStyles
                        : {
                            content: {
                                maxHeight: '90dvh',
                                display: 'flex',
                                flexDirection: 'column',
                                overflow: 'hidden',
                                ...(isViewMode ? { background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)' } : {}),
                            },
                            body: {
                                flex: 1,
                                minHeight: 0,
                                maxHeight: 'calc(90dvh - 72px)',
                                overflowY: 'auto',
                                paddingBottom: 48,
                            },
                        }
                }
            >
                {isViewMode ? (
                    <>
                        {(reviewFormType === 'review' || reviewFormType === 'supervision') && (
                            <Box
                                style={{
                                    position: 'sticky',
                                    top: 0,
                                    zIndex: 100,
                                    background: 'white',
                                    borderBottom: '1px solid #e9ecef',
                                    padding: '12px 20px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: 16,
                                }}
                            >
                                <Text fw={700} size="lg">
                                    {reviewFormType === 'review'
                                        ? `${reviewFormSubType} Employment Review`
                                        : `${reviewFormSubType} Supervision`}
                                </Text>
                                <ActionIcon
                                    variant="subtle"
                                    color="gray"
                                    size="lg"
                                    onClick={() => {
                                        setReviewFormModal(false);
                                        setIsViewMode(false);
                                        setEditingReviewFormId(null);
                                    }}
                                >
                                    <X size={20} />
                                </ActionIcon>
                            </Box>
                        )}
                        <Box p="xl">

                            {/* Review/Appraisal Form View Mode – Branded Employment Review */}
                            {reviewFormType !== 'supervision' && (
                                <>
                            {/* ── Branded Employment Review Form (View) ── */}
                            <Paper p={0} radius="lg" mb="xl" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                                {/* Green/Blue header bar with logo */}
                                <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '20px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <Box>
                                        <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                        <Text size="lg" fw={800} c="white" mt={4}>{reviewFormSubType} Employment Review</Text>
                                    </Box>
                                    <img src="/assets/logo.png" alt="Logo" style={{ height: 55, width: 'auto', borderRadius: '50%', background: 'white', padding: '4px' }} />
                                </Box>

                                <Box p="xl">
                                    {/* Staff Info Row */}
                                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" mb="lg">
                                        <Box p="md" style={{ border: '1px solid #139639', borderRadius: '8px' }}>
                                            <Text size="xs" fw={700} c="#139639" mb={4} tt="uppercase">Staff Name</Text>
                                            <Text size="md" fw={700}>{reviewFormData.staffName || '-'}</Text>
                                        </Box>
                                        <Box p="md" style={{ border: '1px solid #139639', borderRadius: '8px' }}>
                                            <Text size="xs" fw={700} c="#139639" mb={4} tt="uppercase">Start Date</Text>
                                            <Text size="md" fw={700}>{reviewFormData.startDate ? new Date(reviewFormData.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</Text>
                                        </Box>
                                    </SimpleGrid>
                                    <Box p="md" mb="lg" style={{ border: '1px solid #139639', borderRadius: '8px' }}>
                                        <Text size="xs" fw={700} c="#139639" mb={4} tt="uppercase">Date of Review</Text>
                                        <Text size="md" fw={700}>{reviewFormData.dateOfReview ? new Date(reviewFormData.dateOfReview).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</Text>
                                    </Box>

                                    {/* Documentation Comments */}
                                    {reviewFormData.documentationComments && !reviewFormData.documentationComments.startsWith('{') && (
                                        <Box p="md" mb="lg" style={{ border: '1px solid #267FBA', borderRadius: '8px', background: '#f8fdf8' }}>
                                            <Text size="xs" fw={700} c="#267FBA" mb={6} tt="uppercase">{getEmploymentReviewLayout(reviewFormSubType)?.docLabel || 'Check that all documentation is complete and add comments here:'}</Text>
                                            <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{reviewFormData.documentationComments}</Text>
                                        </Box>
                                    )}

                                    {/* Grading Instruction */}
                                    <Box mb="lg" p="sm" style={{ background: 'linear-gradient(135deg, #e3f0f8 0%, #e6f5eb 100%)', borderRadius: '8px', border: '1px solid #b8d4ea' }}>
                                        <Text size="sm" fw={700} c="#139639" ta="center">
                                            {getEmploymentReviewLayout(reviewFormSubType)?.instruction || 'For the following areas please grade each section from 1-4 (1 poor, 2 below average, 3 good and 4 excellent)'}
                                        </Text>
                                    </Box>

                                    {/* Performance Grading */}
                                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mb="lg">
                                        {(getEmploymentReviewLayout(reviewFormSubType) ? getEmploymentReviewLayout(reviewFormSubType)!.grades.map((item) => {
                                            const value = item.slot === 'job'
                                                ? { grade: reviewFormData.jobPerformanceGrade, comment: reviewFormData.reviewerCommentOverallWork }
                                                : item.slot === 'training'
                                                    ? { grade: reviewFormData.trainingDevelopmentGrade, comment: reviewFormData.reviewerCommentProgressTraining }
                                                    : item.slot === 'communication'
                                                        ? { grade: reviewFormData.communicationSkillsGrade, comment: reviewFormData.reviewerCommentTeamWorking }
                                                        : item.slot === 'attendance'
                                                            ? { grade: reviewFormData.attendancePunctualityGrade, comment: reviewFormData.reviewerCommentAttendance }
                                                            : item.slot === 'extra1'
                                                                ? { grade: reviewFormData.familiesGrade, comment: reviewFormData.familiesComment }
                                                                : item.slot === 'extra2'
                                                                    ? { grade: reviewFormData.timekeepingGrade, comment: reviewFormData.timekeepingComment }
                                                                    : item.slot === 'extra3'
                                                                        ? { grade: reviewFormData.extra3Grade, comment: reviewFormData.extra3Comment }
                                                                        : { grade: reviewFormData.extra4Grade, comment: reviewFormData.extra4Comment };
                                            return { label: item.label, ...value };
                                        }) : [
                                            { label: 'Overall work performance', grade: reviewFormData.jobPerformanceGrade, comment: reviewFormData.reviewerCommentOverallWork },
                                            { label: 'Progress in training/induction', grade: reviewFormData.trainingDevelopmentGrade, comment: reviewFormData.reviewerCommentProgressTraining },
                                            { label: 'Team-working performance', grade: reviewFormData.communicationSkillsGrade, comment: reviewFormData.reviewerCommentTeamWorking },
                                            { label: 'Attendance performance', grade: reviewFormData.attendancePunctualityGrade, comment: reviewFormData.reviewerCommentAttendance },
                                        ]).map((item) => (
                                            <Box key={item.label} p="md" style={{ border: '1px solid #139639', borderRadius: '8px' }}>
                                                <Text size="sm" fw={700} c="#333" mb={8}>{item.label}</Text>
                                                {item.grade ? (
                                                    <Group gap={6}>
                                                        <Box style={{
                                                            width: 36, height: 36, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            background: item.grade === '4' ? '#267FBA' : item.grade === '3' ? '#139639' : item.grade === '2' ? '#F57C00' : '#C62828',
                                                            color: 'white', fontWeight: 800, fontSize: '14px',
                                                        }}>
                                                            {item.grade}
                                                        </Box>
                                                        <Text size="sm" c="dimmed">
                                                            {item.grade === '1' ? 'Poor' : item.grade === '2' ? 'Below average' : item.grade === '3' ? 'Good' : item.grade === '4' ? 'Excellent' : ''}
                                                        </Text>
                                                    </Group>
                                                ) : (
                                                    <Text size="sm" c="dimmed">Not graded</Text>
                                                )}
                                                {item.comment && (
                                                    <Box mt="xs">
                                                        <Text fw={600} size="sm" mb={4} c="dimmed">{getEmploymentReviewLayout(reviewFormSubType)?.reasonLabel || 'Comments from the reviewer:'}</Text>
                                                        <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{item.comment}</Text>
                                                    </Box>
                                                )}
                                            </Box>
                                        ))}
                                    </SimpleGrid>

                                    {/* Recommended for Further Review */}
                                    <Box p="md" mb="lg" style={{ border: '2px solid #139639', borderRadius: '8px', background: 'white' }}>
                                        <Text size="sm" fw={800} c="#333" mb={6}>{getEmploymentReviewLayout(reviewFormSubType)?.recommendLabel || DEFAULT_RECOMMEND_LABEL}</Text>
                                        <Text size="md" fw={700}>
                                            {reviewFormData.recommendedForReview === 'YES'
                                                ? 'Yes'
                                                : reviewFormData.recommendedForReview === 'NO'
                                                    ? 'No'
                                                    : 'Not specified'}
                                        </Text>
                                        {(reviewFormData.reviewReasons || getEmploymentReviewLayout(reviewFormSubType)) && (
                                            <Box mt="md" p="sm" style={{ background: 'rgba(255,255,255,0.8)', borderRadius: '6px', borderLeft: '3px solid #139639' }}>
                                                <Text size="xs" fw={700} c="#139639" mb={4}>{getEmploymentReviewLayout(reviewFormSubType)?.reasonsLabel || 'State reasons, and period of review:'}</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{reviewFormData.reviewReasons || '-'}</Text>
                                            </Box>
                                        )}
                                    </Box>

                                    <Divider my="md" color="#267FBA" size="sm" />

                                    {/* Signatures Section */}
                                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                                        <Box p="md" style={{ border: '2px solid #267FBA', borderRadius: '8px', background: !isAdmin ? '#f0fff4' : 'white' }}>
                                            <Text size="sm" fw={800} c="#267FBA" mb={8}>Sign and Date (Care Staff)</Text>
                                            {!isAdmin ? (
                                                <ElectronicSignatureField
                                                    value={reviewFormData.careStaffSignature}
                                                    onChange={(name) => {
                                                        const today = new Date().toISOString().split('T')[0];
                                                        setReviewFormData({
                                                            ...reviewFormData,
                                                            careStaffSignature: name,
                                                            careStaffDate: reviewFormData.careStaffDate || today,
                                                        });
                                                    }}
                                                    onBlur={async (name) => {
                                                        const trimmed = name.trim();
                                                        if (!trimmed || isDrawnSignature(name)) return;
                                                        const today = reviewFormData.careStaffDate || new Date().toISOString().split('T')[0];
                                                        try {
                                                            const token = localStorage.getItem('token');
                                                            await axios.put(
                                                                `/api/v1/staff/review-forms/${editingReviewFormId}`,
                                                                { careStaffSignature: trimmed, careStaffDate: today },
                                                                { headers: { Authorization: `Bearer ${token}` } }
                                                            );
                                                            notifications.show({ title: 'Signed', message: 'Your signature has been saved.', color: '#267FBA' });
                                                            const targetUserId = profile?.user?.id || profile?.id || id;
                                                            const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, { headers: { Authorization: `Bearer ${token}` } });
                                                            setReviewForms(reviewFormsRes.data);
                                                        } catch (err) {
                                                            notifications.show({ title: 'Error', message: 'Failed to save signature.', color: 'red' });
                                                        }
                                                    }}
                                                />
                                            ) : (
                                                <ElectronicSignatureField
                                                    value={reviewFormData.careStaffSignature}
                                                    onChange={(name) => {
                                                        const today = new Date().toISOString().split('T')[0];
                                                        setReviewFormData({
                                                            ...reviewFormData,
                                                            careStaffSignature: name,
                                                            careStaffDate: reviewFormData.careStaffDate || today,
                                                        });
                                                    }}
                                                />
                                            )}
                                            {reviewFormData.careStaffDate && (
                                                <Group gap={4} mt={8}>
                                                    <Calendar size={14} color="gray" />
                                                    <Text size="xs" c="dimmed" fw={600}>{new Date(reviewFormData.careStaffDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
                                                </Group>
                                            )}
                                        </Box>
                                        <Box p="md" style={{ border: '1px solid #139639', borderRadius: '8px' }}>
                                            <Text size="sm" fw={800} c="#139639" mb={8}>Sign and Date (Reviewer)</Text>
                                            {isAdmin ? (
                                                <ElectronicSignatureField
                                                    value={reviewFormData.reviewerSignature}
                                                    onChange={(name) => {
                                                        const today = new Date().toISOString().split('T')[0];
                                                        setReviewFormData({
                                                            ...reviewFormData,
                                                            reviewerSignature: name,
                                                            reviewerDate: reviewFormData.reviewerDate || today,
                                                        });
                                                    }}
                                                />
                                            ) : (
                                                <>
                                                    {reviewFormData.reviewerSignature ? (
                                                        <ElectronicSignatureField value={reviewFormData.reviewerSignature} readOnly />
                                                    ) : (
                                                        <Paper withBorder p="md" style={{ textAlign: 'center', minHeight: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}>
                                                            <Text size="sm" c="dimmed">Awaiting reviewer signature</Text>
                                                        </Paper>
                                                    )}
                                                </>
                                            )}
                                            {reviewFormData.reviewerDate && (
                                                <Group gap={4} mt={8}>
                                                    <Calendar size={14} color="gray" />
                                                    <Text size="xs" c="dimmed" fw={600}>{new Date(reviewFormData.reviewerDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
                                                </Group>
                                            )}
                                        </Box>
                                    </SimpleGrid>
                                </Box>
                            </Paper>
                                </>
                            )}

                            {/* Supervision Form View Mode */}
                            {reviewFormType === 'supervision' && (
                                <>
                                    {/* Staff Information Section */}
                                    <Paper p="lg" radius="lg" mb="lg" withBorder style={{ background: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                        <Group gap="md" mb="md">
                                            <ThemeIcon variant="gradient" gradient={{ from: 'brandBlue.6', to: 'cyan', deg: 90 }} size="lg" radius="md">
                                                <User size={20} />
                                            </ThemeIcon>
                                            <Title order={4} size={20} fw={700}>Supervision Information</Title>
                                        </Group>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" mt="md">
                                            <Box p="md" style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)', borderRadius: '8px' }}>
                                                <Text size="xs" fw={600} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervisee Name</Text>
                                                <Text size="lg" fw={700} c="dark.8">{reviewFormData.superviseeName || reviewFormData.staffName || '-'}</Text>
                                            </Box>
                                            <Box p="md" style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)', borderRadius: '8px' }}>
                                                <Text size="xs" fw={600} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervisor Name</Text>
                                                <Text size="lg" fw={700} c="dark.8">{reviewFormData.supervisorName || '-'}</Text>
                                            </Box>
                                        </SimpleGrid>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" mt="md">
                                            <Box p="md" style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)', borderRadius: '8px' }}>
                                                <Text size="xs" fw={600} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervision Date</Text>
                                                <Text size="lg" fw={700} c="dark.8">{reviewFormData.supervisionDate ? new Date(reviewFormData.supervisionDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</Text>
                                            </Box>
                                            <Box p="md" style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)', borderRadius: '8px' }}>
                                                <Text size="xs" fw={600} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervision Frequency</Text>
                                                <Text size="lg" fw={700} c="dark.8">{reviewFormData.supervisionFrequency || '-'}</Text>
                                            </Box>
                                        </SimpleGrid>
                                    </Paper>

                                    {/* Supervision Questions Section */}
                                    <Paper p="lg" radius="lg" mb="lg" withBorder style={{ background: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                        <Group gap="md" mb="md">
                                            <ThemeIcon variant="gradient" gradient={{ from: 'brandBlue.6', to: 'cyan', deg: 90 }} size="lg" radius="md">
                                                <FileText size={20} />
                                            </ThemeIcon>
                                            <Title order={4} size={20} fw={700}>Supervision Discussion</Title>
                                        </Group>
                                        {reviewFormData.agreedActionsLastReview && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Agreed Actions from Last Review</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.agreedActionsLastReview}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.roleExperience && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Role Experience</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.roleExperience}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.newSkillsUsed && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>New Skills Used</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.newSkillsUsed}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.challengesFaced && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Challenges Faced</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.challengesFaced}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.trainingImplementation && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Training Implementation</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.trainingImplementation}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.personalDevelopment && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Personal Development</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.personalDevelopment}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.goalsBeforeNextSupervision && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Goals Before Next Supervision</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.goalsBeforeNextSupervision}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.supervisorFeedback && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervisor Feedback</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.supervisorFeedback}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.otherDiscussionAreas && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Other Discussion Areas</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.otherDiscussionAreas}
                                                </Text>
                                            </Box>
                                        )}
                                        {reviewFormData.agreedActions && (
                                            <Box mb="md">
                                                <Text size="xs" fw={700} c="dimmed" mb={6} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Agreed Actions</Text>
                                                <Text size="sm" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, color: '#495057' }}>
                                                    {reviewFormData.agreedActions}
                                                </Text>
                                            </Box>
                                        )}
                                    </Paper>

                                    {/* Signatures Section for Supervision */}
                                    {(reviewFormData.superviseeSignature || reviewFormData.supervisorSignature) && (
                                        <Paper p="lg" radius="lg" mb="lg" withBorder style={{ background: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
                                            <Group gap="md" mb="lg">
                                                <ThemeIcon variant="gradient" gradient={{ from: 'brandBlue.6', to: 'cyan', deg: 90 }} size="lg" radius="md">
                                                    <Edit size={20} />
                                                </ThemeIcon>
                                                <Title order={4} size={20} fw={700}>Signatures & Verification</Title>
                                            </Group>
                                            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                                                {reviewFormData.superviseeSignature && (
                                                    <Paper p="lg" radius="md" withBorder style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)' }}>
                                                        <Text size="xs" fw={700} c="dimmed" mb={8} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervisee Signature</Text>
                                                        <ElectronicSignatureField value={reviewFormData.superviseeSignature} readOnly />
                                                        {reviewFormData.superviseeSignatureDate && (
                                                            <Group gap={4} mt={8} align="center">
                                                                <Calendar size={14} color="gray" />
                                                                <Text size="xs" c="dimmed" fw={600}>
                                                                    {new Date(reviewFormData.superviseeSignatureDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                                                                </Text>
                                                            </Group>
                                                        )}
                                                    </Paper>
                                                )}
                                                {reviewFormData.supervisorSignature && (
                                                    <Paper p="lg" radius="md" withBorder style={{ background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)' }}>
                                                        <Text size="xs" fw={700} c="dimmed" mb={8} tt="uppercase" style={{ letterSpacing: '0.5px' }}>Supervisor Signature</Text>
                                                        <ElectronicSignatureField value={reviewFormData.supervisorSignature} readOnly />
                                                        {reviewFormData.supervisorSignatureDate && (
                                                            <Group gap={4} mt={8} align="center">
                                                                <Calendar size={14} color="gray" />
                                                                <Text size="xs" c="dimmed" fw={600}>
                                                                    {new Date(reviewFormData.supervisorSignatureDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                                                                </Text>
                                                            </Group>
                                                        )}
                                                    </Paper>
                                                )}
                                            </SimpleGrid>
                                        </Paper>
                                    )}
                                </>
                            )}
                        </Box>
                    </>
                ) : (
                    <>
                        {(reviewFormType === 'review' || reviewFormType === 'supervision') && (
                            <Box
                                style={{
                                    position: 'sticky',
                                    top: 0,
                                    zIndex: 100,
                                    background: 'white',
                                    borderBottom: '1px solid #e9ecef',
                                    padding: '12px 20px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginBottom: 16,
                                }}
                            >
                                <Text fw={700} size="lg">
                                    {reviewFormType === 'review'
                                        ? `${reviewFormSubType} Employment Review`
                                        : `${reviewFormSubType} Supervision`}
                                </Text>
                                <ActionIcon
                                    variant="subtle"
                                    color="gray"
                                    size="lg"
                                    onClick={() => {
                                        setReviewFormModal(false);
                                        setIsViewMode(false);
                                        setEditingReviewFormId(null);
                                    }}
                                >
                                    <X size={20} />
                                </ActionIcon>
                            </Box>
                        )}
                        <Box p="xl">
                            {reviewFormType === 'supervision' && (reviewFormSubType === '1st Year 6th Month' || reviewFormSubType === '2nd Year 6th Month') ? (
                                <Stack gap="lg">
                                    {/* Supervision Form Edit Mode */}
                                    <Paper p="lg" radius="lg" withBorder>
                                        <Title order={4} mb="md">Supervision Form</Title>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mb="md">
                                            <TextInput
                                                label="Supervisee Name"
                                                value={reviewFormData.superviseeName}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, superviseeName: e.target.value })}
                                                required
                                            />
                                            <TextInput
                                                label="Supervisor Name"
                                                value={reviewFormData.supervisorName}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, supervisorName: e.target.value })}
                                            />
                                        </SimpleGrid>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mb="md">
                                            <TextInput
                                                label="Supervision Date"
                                                type="date"
                                                value={reviewFormData.supervisionDate}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, supervisionDate: e.target.value })}
                                                required
                                            />
                                            <TextInput
                                                label="Supervision Frequency"
                                                value={reviewFormData.supervisionFrequency}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, supervisionFrequency: e.target.value })}
                                            />
                                        </SimpleGrid>
                                        <Textarea
                                            label="Review of Previous Actions / Supervision Topics"
                                            value={reviewFormData.agreedActionsLastReview}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, agreedActionsLastReview: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="How did you find your role as a care staff member, and what have you learned?"
                                            value={reviewFormData.roleExperience}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, roleExperience: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="What new skills have I used as a care staff member?"
                                            value={reviewFormData.newSkillsUsed}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, newSkillsUsed: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="What challenges have I faced since my last review, and how have I managed and overcome them?"
                                            value={reviewFormData.challengesFaced}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, challengesFaced: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="How do I continue to apply the knowledge I gained from training and qualifications I have achieved in my everyday work?"
                                            value={reviewFormData.trainingImplementation}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, trainingImplementation: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="What do I want to learn for my personal development, and how can I put this learning into practice?"
                                            value={reviewFormData.personalDevelopment}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, personalDevelopment: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="What do I want to achieve before my next supervision?"
                                            value={reviewFormData.goalsBeforeNextSupervision}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, goalsBeforeNextSupervision: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="Feedback from supervisor"
                                            value={reviewFormData.supervisorFeedback}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, supervisorFeedback: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="Other areas of discussion"
                                            value={reviewFormData.otherDiscussionAreas}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, otherDiscussionAreas: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                        <Textarea
                                            label="Agreed actions"
                                            value={reviewFormData.agreedActions}
                                            onChange={(e) => setReviewFormData({ ...reviewFormData, agreedActions: e.target.value })}
                                            minRows={3}
                                            mb="md"
                                        />
                                    </Paper>

                                    <Group justify="flex-end" mt="xl">
                                        <Button variant="default" onClick={() => {
                                            setReviewFormModal(false);
                                            setIsViewMode(false);
                                            setEditingReviewFormId(null);
                                        }}>
                                            Cancel
                                        </Button>
                                        <Button
                                            color="brandBlue"
                                            loading={reviewFormLoading}
                                            onClick={async () => {
                                                if (!reviewFormData.superviseeName || !reviewFormData.supervisionDate) {
                                                    notifications.show({
                                                        title: 'Validation Error',
                                                        message: 'Please fill in all required fields',
                                                        color: 'red',
                                                    });
                                                    return;
                                                }

                                                setReviewFormLoading(true);
                                                try {
                                                    const token = localStorage.getItem('token');
                                                    const targetUserId = profile?.user?.id || profile?.id || id;

                                                    if (!targetUserId) {
                                                        throw new Error('Staff ID not found');
                                                    }

                                                    // Prepare supervision data as JSON
                                                    const supervisionData = {
                                                        type: 'supervision',
                                                        data: {
                                                            superviseeName: reviewFormData.superviseeName,
                                                            supervisorName: reviewFormData.supervisorName,
                                                            supervisionDate: reviewFormData.supervisionDate,
                                                            supervisionFrequency: reviewFormData.supervisionFrequency,
                                                            agreedActionsLastReview: reviewFormData.agreedActionsLastReview,
                                                            roleExperience: reviewFormData.roleExperience,
                                                            newSkillsUsed: reviewFormData.newSkillsUsed,
                                                            challengesFaced: reviewFormData.challengesFaced,
                                                            trainingImplementation: reviewFormData.trainingImplementation,
                                                            personalDevelopment: reviewFormData.personalDevelopment,
                                                            goalsBeforeNextSupervision: reviewFormData.goalsBeforeNextSupervision,
                                                            supervisorFeedback: reviewFormData.supervisorFeedback,
                                                            otherDiscussionAreas: reviewFormData.otherDiscussionAreas,
                                                            agreedActions: reviewFormData.agreedActions,
                                                            superviseeSignature: reviewFormData.superviseeSignature,
                                                            superviseeSignatureDate: reviewFormData.superviseeSignatureDate,
                                                            supervisorSignature: reviewFormData.supervisorSignature,
                                                            supervisorSignatureDate: reviewFormData.supervisorSignatureDate
                                                        }
                                                    };

                                                    const formData = {
                                                        formType: 'supervision',
                                                        formSubType: reviewFormSubType,
                                                        staffName: reviewFormData.staffName || reviewFormData.superviseeName,
                                                        startDate: reviewFormData.startDate,
                                                        dateOfReview: reviewFormData.supervisionDate || reviewFormData.dateOfReview,
                                                        documentationComments: JSON.stringify(supervisionData),
                                                        careStaffSignature: reviewFormData.superviseeSignature,
                                                        careStaffDate: reviewFormData.superviseeSignatureDate,
                                                        reviewerSignature: reviewFormData.supervisorSignature,
                                                        reviewerDate: reviewFormData.supervisorSignatureDate
                                                    };

                                                    if (editingReviewFormId) {
                                                        // Update existing form
                                                        await axios.put(
                                                            `/api/v1/staff/review-forms/${editingReviewFormId}`,
                                                            formData,
                                                            { headers: { Authorization: `Bearer ${token}` } }
                                                        );
                                                        notifications.show({
                                                            title: 'Success',
                                                            message: 'Supervision form updated successfully',
                                                            color: '#267FBA',
                                                        });
                                                    } else {
                                                        // Create new form
                                                        await axios.post(
                                                            `/api/v1/staff/${targetUserId}/review-forms`,
                                                            formData,
                                                            { headers: { Authorization: `Bearer ${token}` } }
                                                        );
                                                        notifications.show({
                                                            title: 'Success',
                                                            message: 'Supervision form saved successfully',
                                                            color: '#267FBA',
                                                        });
                                                    }

                                                    // Refresh review forms
                                                    const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                                                        headers: { Authorization: `Bearer ${token}` }
                                                    });
                                                    setReviewForms(reviewFormsRes.data);

                                                    setReviewFormModal(false);
                                                    setIsViewMode(false);
                                                    setEditingReviewFormId(null);
                                                } catch (error: any) {
                                                    console.error('Failed to save supervision form', error);
                                                    let errorMessage = 'Failed to save supervision form';
                                                    if (error.response?.status === 401) {
                                                        errorMessage = 'Your session has expired. Please login again.';
                                                        localStorage.removeItem('token');
                                                        localStorage.removeItem('role');
                                                        setTimeout(() => {
                                                            window.location.href = '/login';
                                                        }, 1500);
                                                    } else if (error.response?.status === 403) {
                                                        errorMessage = 'You do not have permission to save this form. Please ensure you are logged in as an admin.';
                                                    } else if (error.response?.data?.message) {
                                                        errorMessage = error.response.data.message;
                                                    }
                                                    notifications.show({
                                                        title: 'Error',
                                                        message: errorMessage,
                                                        color: 'red',
                                                    });
                                                } finally {
                                                    setReviewFormLoading(false);
                                                }
                                            }}
                                        >
                                            Save Form
                                        </Button>
                                    </Group>
                                </Stack>
                            ) : (
                                <Stack gap="lg">
                                    {/* ── Branded Employment Review Form (Edit Mode – Admin) ── */}
                                    <Paper p={0} radius="lg" withBorder style={{ border: '3px solid #267FBA', overflow: 'hidden' }}>
                                        {/* Green/Blue header with logo */}
                                        <Box style={{ background: 'linear-gradient(135deg, #139639 0%, #267FBA 100%)', padding: '20px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Box>
                                                <Text size="xl" fw={900} c="white" tt="uppercase" style={{ letterSpacing: '2px' }}>Lets Care All</Text>
                                                <Text size="lg" fw={800} c="white" mt={4}>{reviewFormSubType} Employment Review</Text>
                                            </Box>
                                            <img src="/assets/logo.png" alt="Logo" style={{ height: 55, width: 'auto', borderRadius: '50%', background: 'white', padding: '4px' }} />
                                        </Box>

                                        <Box p="xl">
                                            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mb="md">
                                                <TextInput
                                                    label="Staff Name"
                                                    value={reviewFormData.staffName}
                                                    onChange={(e) => setReviewFormData({ ...reviewFormData, staffName: e.target.value })}
                                                    required
                                                    styles={{ label: { color: '#139639', fontWeight: 700 } }}
                                                />
                                                <TextInput
                                                    label="Start Date"
                                                    type="date"
                                                    value={reviewFormData.startDate}
                                                    onChange={(e) => setReviewFormData({ ...reviewFormData, startDate: e.target.value })}
                                                    styles={{ label: { color: '#139639', fontWeight: 700 } }}
                                                />
                                            </SimpleGrid>
                                            <TextInput
                                                label="Date of Review"
                                                type="date"
                                                value={reviewFormData.dateOfReview}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, dateOfReview: e.target.value })}
                                                required
                                                mb="md"
                                                styles={{ label: { color: '#139639', fontWeight: 700 } }}
                                            />
                                            <Textarea
                                                label={getEmploymentReviewLayout(reviewFormSubType)?.docLabel || 'Check that all documentation is complete and add comments here:'}
                                                value={reviewFormData.documentationComments}
                                                onChange={(e) => setReviewFormData({ ...reviewFormData, documentationComments: e.target.value })}
                                                minRows={3}
                                                mb="md"
                                                styles={{ label: { color: '#267FBA', fontWeight: 700 } }}
                                            />

                                            {/* Grading Instruction */}
                                            <Box mb="md" p="sm" style={{ background: 'linear-gradient(135deg, #e3f0f8 0%, #e6f5eb 100%)', borderRadius: '8px', border: '1px solid #b8d4ea' }}>
                                                <Text size="sm" fw={700} c="#139639" ta="center">
                                                    {getEmploymentReviewLayout(reviewFormSubType)?.instruction || 'For the following areas please grade each section from 1-4 (1 poor, 2 below average, 3 good and 4 excellent)'}
                                                </Text>
                                            </Box>

                                            {(() => {
                                                const layout = getEmploymentReviewLayout(reviewFormSubType);
                                                const gradeOptions = [
                                                    { value: '1', label: '1 Poor' },
                                                    { value: '2', label: '2 Below Average' },
                                                    { value: '3', label: '3 Good' },
                                                    { value: '4', label: '4 Excellent' },
                                                ];
                                                const reasonLabel = layout?.reasonLabel || 'Comments from the reviewer:';
                                                const fields = layout ? layout.grades : [
                                                    { label: 'Overall work performance', slot: 'job' as const },
                                                    { label: 'Progress in training/induction', slot: 'training' as const },
                                                    { label: 'Team-working performance', slot: 'communication' as const },
                                                    { label: 'Attendance performance', slot: 'attendance' as const },
                                                ];
                                                const read = (slot: string) => {
                                                    if (slot === 'job') return { grade: reviewFormData.jobPerformanceGrade, comment: reviewFormData.reviewerCommentOverallWork };
                                                    if (slot === 'training') return { grade: reviewFormData.trainingDevelopmentGrade, comment: reviewFormData.reviewerCommentProgressTraining };
                                                    if (slot === 'communication') return { grade: reviewFormData.communicationSkillsGrade, comment: reviewFormData.reviewerCommentTeamWorking };
                                                    if (slot === 'attendance') return { grade: reviewFormData.attendancePunctualityGrade, comment: reviewFormData.reviewerCommentAttendance };
                                                    if (slot === 'extra1') return { grade: reviewFormData.familiesGrade, comment: reviewFormData.familiesComment };
                                                    if (slot === 'extra2') return { grade: reviewFormData.timekeepingGrade, comment: reviewFormData.timekeepingComment };
                                                    if (slot === 'extra3') return { grade: reviewFormData.extra3Grade, comment: reviewFormData.extra3Comment };
                                                    return { grade: reviewFormData.extra4Grade, comment: reviewFormData.extra4Comment };
                                                };
                                                const write = (slot: string, patch: { grade?: string; comment?: string }) => {
                                                    const current = read(slot);
                                                    const grade = patch.grade !== undefined ? patch.grade : current.grade;
                                                    const comment = patch.comment !== undefined ? patch.comment : current.comment;
                                                    if (slot === 'job') setReviewFormData({ ...reviewFormData, jobPerformanceGrade: grade, reviewerCommentOverallWork: comment });
                                                    else if (slot === 'training') setReviewFormData({ ...reviewFormData, trainingDevelopmentGrade: grade, reviewerCommentProgressTraining: comment });
                                                    else if (slot === 'communication') setReviewFormData({ ...reviewFormData, communicationSkillsGrade: grade, reviewerCommentTeamWorking: comment });
                                                    else if (slot === 'attendance') setReviewFormData({ ...reviewFormData, attendancePunctualityGrade: grade, reviewerCommentAttendance: comment });
                                                    else if (slot === 'extra1') setReviewFormData({ ...reviewFormData, familiesGrade: grade, familiesComment: comment });
                                                    else if (slot === 'extra2') setReviewFormData({ ...reviewFormData, timekeepingGrade: grade, timekeepingComment: comment });
                                                    else if (slot === 'extra3') setReviewFormData({ ...reviewFormData, extra3Grade: grade, extra3Comment: comment });
                                                    else setReviewFormData({ ...reviewFormData, extra4Grade: grade, extra4Comment: comment });
                                                };
                                                return (
                                                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" mb="md">
                                                        {fields.map((field) => {
                                                            const value = read(field.slot);
                                                            return (
                                                                <Box key={field.label}>
                                                                    <Select
                                                                        label={field.label}
                                                                        value={value.grade}
                                                                        onChange={(next) => write(field.slot, { grade: next || '' })}
                                                                        data={gradeOptions}
                                                                        placeholder="Select grade (1-4)"
                                                                        styles={{ label: { color: '#139639', fontWeight: 700 } }}
                                                                    />
                                                                    <Box mt="xs">
                                                                        <Text fw={600} size="sm" mb={4}>{reasonLabel}</Text>
                                                                        <Textarea
                                                                            value={value.comment || ''}
                                                                            onChange={(e) => write(field.slot, { comment: e.target.value })}
                                                                            minRows={2}
                                                                            radius="md"
                                                                        />
                                                                    </Box>
                                                                </Box>
                                                            );
                                                        })}
                                                    </SimpleGrid>
                                                );
                                            })()}

                                            <Divider my="md" color="#267FBA" size="sm" />

                                            <Box mb="md">
                                                <Text size="sm" fw={700} c="#267FBA" mb={6}>
                                                    {getEmploymentReviewLayout(reviewFormSubType)?.recommendLabel || DEFAULT_RECOMMEND_LABEL}
                                                </Text>
                                                <SegmentedControl
                                                    fullWidth
                                                    value={reviewFormData.recommendedForReview || ''}
                                                    onChange={(value) => setReviewFormData({ ...reviewFormData, recommendedForReview: value || '' })}
                                                    data={[
                                                        { label: 'Yes', value: 'YES' },
                                                        { label: 'No', value: 'NO' },
                                                    ]}
                                                />
                                            </Box>
                                            {(getEmploymentReviewLayout(reviewFormSubType) || reviewFormData.recommendedForReview === 'YES') && (
                                                <Textarea
                                                    label={getEmploymentReviewLayout(reviewFormSubType)?.reasonsLabel || 'State reasons, and period of review:'}
                                                    value={reviewFormData.reviewReasons}
                                                    onChange={(e) => setReviewFormData({ ...reviewFormData, reviewReasons: e.target.value })}
                                                    minRows={3}
                                                    mb="md"
                                                    styles={{ label: { color: '#267FBA', fontWeight: 700 } }}
                                                />
                                            )}

                                            <Divider my="md" color="#139639" size="sm" />

                                            {/* Signatures */}
                                            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                                                <Box>
                                                    <ElectronicSignatureField
                                                        value={reviewFormData.careStaffSignature}
                                                        onChange={(name) => {
                                                            const today = new Date().toISOString().split('T')[0];
                                                            setReviewFormData({
                                                                ...reviewFormData,
                                                                careStaffSignature: name,
                                                                careStaffDate: reviewFormData.careStaffDate || today,
                                                            });
                                                        }}
                                                    />
                                                    <TextInput
                                                        label="Date"
                                                        type="date"
                                                        value={reviewFormData.careStaffDate}
                                                        onChange={(e) => setReviewFormData({ ...reviewFormData, careStaffDate: e.target.value })}
                                                        mt="xs"
                                                        styles={{ label: { color: '#267FBA', fontWeight: 700 } }}
                                                    />
                                                </Box>
                                                <Box>
                                                    <ElectronicSignatureField
                                                        value={reviewFormData.reviewerSignature}
                                                        onChange={(name) => {
                                                            const today = new Date().toISOString().split('T')[0];
                                                            setReviewFormData({
                                                                ...reviewFormData,
                                                                reviewerSignature: name,
                                                                reviewerDate: reviewFormData.reviewerDate || today,
                                                            });
                                                        }}
                                                    />
                                                    <TextInput
                                                        label="Date"
                                                        type="date"
                                                        value={reviewFormData.reviewerDate}
                                                        onChange={(e) => setReviewFormData({ ...reviewFormData, reviewerDate: e.target.value })}
                                                        mt="xs"
                                                        styles={{ label: { color: '#139639', fontWeight: 700 } }}
                                                    />
                                                </Box>
                                            </SimpleGrid>
                                        </Box>
                                    </Paper>

                                    <Group justify="flex-end" mt="xl">
                                        <Button variant="default" onClick={() => {
                                            setReviewFormModal(false);
                                            setIsViewMode(false);
                                            setEditingReviewFormId(null);
                                        }}>
                                            Cancel
                                        </Button>
                                        <Button
                                            color="brandBlue"
                                            loading={reviewFormLoading}
                                            onClick={async () => {
                                                if (!reviewFormData.staffName || !reviewFormData.dateOfReview) {
                                                    notifications.show({
                                                        title: 'Validation Error',
                                                        message: 'Please fill in all required fields',
                                                        color: 'red',
                                                    });
                                                    return;
                                                }

                                                setReviewFormLoading(true);
                                                try {
                                                    const token = localStorage.getItem('token');
                                                    const targetUserId = profile?.user?.id || profile?.id || id;

                                                    if (!targetUserId) {
                                                        throw new Error('Staff ID not found');
                                                    }

                                                    const formData = {
                                                        formType: reviewFormType,
                                                        formSubType: reviewFormSubType,
                                                        staffName: reviewFormData.staffName,
                                                        startDate: reviewFormData.startDate,
                                                        dateOfReview: reviewFormData.dateOfReview,
                                                        documentationComments: getEmploymentReviewLayout(reviewFormSubType)
                                                            ? packThirdMonthDocumentation(reviewFormData.documentationComments, {
                                                                familiesGrade: reviewFormData.familiesGrade,
                                                                familiesComment: reviewFormData.familiesComment,
                                                                timekeepingGrade: reviewFormData.timekeepingGrade,
                                                                timekeepingComment: reviewFormData.timekeepingComment,
                                                                extra3Grade: reviewFormData.extra3Grade,
                                                                extra3Comment: reviewFormData.extra3Comment,
                                                                extra4Grade: reviewFormData.extra4Grade,
                                                                extra4Comment: reviewFormData.extra4Comment,
                                                            })
                                                            : reviewFormData.documentationComments,
                                                        jobPerformanceGrade: reviewFormData.jobPerformanceGrade,
                                                        jobPerformanceReason: reviewFormData.reviewerCommentOverallWork,
                                                        trainingDevelopmentGrade: reviewFormData.trainingDevelopmentGrade,
                                                        trainingDevelopmentReason: reviewFormData.reviewerCommentProgressTraining,
                                                        communicationSkillsGrade: reviewFormData.communicationSkillsGrade,
                                                        communicationSkillsReason: reviewFormData.reviewerCommentTeamWorking,
                                                        attendancePunctualityGrade: reviewFormData.attendancePunctualityGrade,
                                                        attendancePunctualityReason: reviewFormData.reviewerCommentAttendance,
                                                        recommendedForReview: reviewFormData.recommendedForReview,
                                                        reviewReasons: reviewFormData.reviewReasons,
                                                        careStaffSignature: reviewFormData.careStaffSignature,
                                                        careStaffDate: reviewFormData.careStaffDate,
                                                        reviewerSignature: reviewFormData.reviewerSignature,
                                                        reviewerDate: reviewFormData.reviewerDate
                                                    };

                                                    if (editingReviewFormId) {
                                                        // Update existing form
                                                        await axios.put(
                                                            `/api/v1/staff/review-forms/${editingReviewFormId}`,
                                                            formData,
                                                            { headers: { Authorization: `Bearer ${token}` } }
                                                        );
                                                        notifications.show({
                                                            title: 'Success',
                                                            message: 'Form updated successfully',
                                                            color: '#267FBA',
                                                        });
                                                    } else {
                                                        // Create new form
                                                        await axios.post(
                                                            `/api/v1/staff/${targetUserId}/review-forms`,
                                                            formData,
                                                            { headers: { Authorization: `Bearer ${token}` } }
                                                        );
                                                        notifications.show({
                                                            title: 'Success',
                                                            message: 'Form saved successfully',
                                                            color: '#267FBA',
                                                        });
                                                    }

                                                    // Refresh review forms
                                                    const reviewFormsRes = await axios.get(`/api/v1/staff/${targetUserId}/review-forms`, {
                                                        headers: { Authorization: `Bearer ${token}` }
                                                    });
                                                    setReviewForms(reviewFormsRes.data);

                                                    setReviewFormModal(false);
                                                    setIsViewMode(false);
                                                    setEditingReviewFormId(null);
                                                } catch (error: any) {
                                                    console.error('Failed to save form', error);
                                                    let errorMessage = 'Failed to save form';
                                                    if (error.response?.status === 401) {
                                                        errorMessage = 'Your session has expired. Please login again.';
                                                        localStorage.removeItem('token');
                                                        localStorage.removeItem('role');
                                                        setTimeout(() => {
                                                            window.location.href = '/login';
                                                        }, 1500);
                                                    } else if (error.response?.status === 403) {
                                                        errorMessage = 'You do not have permission to save this form. Please ensure you are logged in as an admin.';
                                                    } else if (error.response?.data?.message) {
                                                        errorMessage = error.response.data.message;
                                                    }
                                                    notifications.show({
                                                        title: 'Error',
                                                        message: errorMessage,
                                                        color: 'red',
                                                    });
                                                } finally {
                                                    setReviewFormLoading(false);
                                                }
                                            }}
                                        >
                                            Save Form
                                        </Button>
                                    </Group>
                                </Stack>
                            )}
                        </Box>
                    </>
                )}
            </Modal>
            <Modal
                opened={reviewDocumentHtml !== null}
                onClose={() => setReviewDocumentHtml(null)}
                size="90%"
                title="Review form"
                styles={{ body: { paddingTop: 8 } }}
            >
                <Group justify="flex-end" mb="sm">
                    <Button
                        color="brandBlue"
                        leftSection={<Printer size={16} />}
                        onClick={() => reviewDocumentFrame.current?.contentWindow?.print()}
                    >
                        Print
                    </Button>
                </Group>
                <iframe
                    ref={reviewDocumentFrame}
                    title="Saved review form"
                    srcDoc={reviewDocumentHtml || ''}
                    style={{ width: '100%', height: '75vh', border: '1px solid #e5e7eb', background: '#fff' }}
                />
            </Modal>
        </Box>
    );
};