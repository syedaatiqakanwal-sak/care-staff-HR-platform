import { StrictMode, Suspense, lazy, createContext, useContext, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider, AppShell, Group, Drawer, Burger, Box, Center, Loader } from '@mantine/core'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { theme } from './theme'
import { LandingPage } from './components/LandingPage'
import { LoginPage } from './components/LoginPage'
import { SignupPage } from './components/SignupPage'
import { DashboardView } from './components/DashboardView'
import { TopHeader } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { ForgotPasswordPage } from './components/ForgotPasswordPage'
import { PageWrapper } from './components/PageWrapper'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AdminRoute, StrictAdminRoute, AuditViewRoute } from './components/RoleRoute'
import { PoliciesPage } from './components/PoliciesPage'
import { PolicyReportsPage } from './components/PolicyReportsPage'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useState, useEffect } from 'react'
import { Notifications } from '@mantine/notifications'
import { SidebarProvider, useSidebar } from './contexts/SidebarContext'
import { limitDateYearInput } from './utils/dateInputLimit'
import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import './index.css'

// Heavy pages are lazy-loaded so the initial bundle stays small.
const StaffDirectoryPage = lazy(() => import('./components/StaffDirectoryPage').then((m) => ({ default: m.StaffDirectoryPage })))
const StaffProfilePage = lazy(() => import('./components/StaffProfilePage').then((m) => ({ default: m.StaffProfilePage })))
const CoursesPage = lazy(() => import('./components/CoursesPage').then((m) => ({ default: m.CoursesPage })))
const SettingsPage = lazy(() => import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const ApiTokensPage = lazy(() => import('./components/ApiTokensPage').then((m) => ({ default: m.ApiTokensPage })))
const BackupPage = lazy(() => import('./components/BackupPage').then((m) => ({ default: m.BackupPage })))
const PoliciesManagePage = lazy(() => import('./components/PoliciesManagePage').then((m) => ({ default: m.PoliciesManagePage })))
const PolicyAnalytics = lazy(() => import('./components/PolicyAnalytics').then((m) => ({ default: m.PolicyAnalytics })))
const HrReportsPage = lazy(() => import('./components/HrReportsPage').then((m) => ({ default: m.HrReportsPage })))
const AuditLogPage = lazy(() => import('./components/AuditLogPage').then((m) => ({ default: m.AuditLogPage })))
const ReferenceSubmissionPage = lazy(() => import('./components/ReferenceSubmissionPage').then((m) => ({ default: m.ReferenceSubmissionPage })))
const ReferenceAnalyticsPage = lazy(() => import('./components/ReferenceAnalyticsPage').then((m) => ({ default: m.ReferenceAnalyticsPage })))
const HrAnalyticsPage = lazy(() => import('./components/HrAnalyticsPage').then((m) => ({ default: m.HrAnalyticsPage })))
const DbsAnalyticsPage = lazy(() => import('./components/DbsAnalyticsPage'))
const RtwAnalyticsPage = lazy(() => import('./components/RtwAnalyticsPage'))
const ScheduledFormsPage = lazy(() => import('./components/ScheduledFormsPage'))
const TrainingOverviewPage = lazy(() => import('./pages/TrainingOverviewPage').then((m) => ({ default: m.TrainingOverviewPage })))
const TrainingOverviewDetailPage = lazy(() => import('./pages/TrainingOverviewDetailPage').then((m) => ({ default: m.TrainingOverviewDetailPage })))

const PageLoadingFallback = () => (
    <Center h="60vh">
        <Loader color="brandGreen.6" />
    </Center>
)

// Global Safeguard CSS to force interactivity
const GlobalStyles = () => (
  <style>
    {`
      /* GLOBAL NUCLEAR FIX FOR INTERACTIVITY & VISIBILITY */
      html, body {
        overflow-x: hidden;
        height: 100%;
        margin: 0;
        pointer-events: auto !important;
        background-color: #F5F5F5 !important;
      }

      #root {
        height: 100%;
        min-height: 100%;
        pointer-events: auto !important;
        background-color: #F5F5F5 !important;
      }

      /* Disable ALL backdrop blurs globally - can cause rendering 'blackouts' */
      * {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }

      /* Force all interactive elements to be clickable, but don't disrupt layout */
      button, a, input, select, textarea, [role="button"], .mantine-UnstyledButton-root, .mantine-Button-root, .mantine-Tabs-tab {
        pointer-events: auto !important;
        cursor: pointer !important;
      }

      /* --- DELETED THE MODAL KILLER CODE HERE --- */
      /* The lines that set display:none !important on .mantine-Modal-root were removed */
      /* This allows your "Add Course" popup to finally show up! */

      /* Ensure the main content is visible and interactive */
      main, .mantine-AppShell-main {
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
      }

      :root {
        --ilc-primary: #139639;
        --ilc-secondary: #267FBA;
        --ilc-neutral: #E2E1E8;
      }

      body {
        font-family: system-ui, -apple-system, sans-serif !important;
      }

      h1, h2, h3, .heading, .title, [class*="heading"], [class*="title"] {
        font-family: Roboto, sans-serif !important;
      }

      h4, h5, h6, .subheading, .card-title, [class*="subheading"] {
        font-family: Lato, sans-serif !important;
      }

      a {
        color: var(--ilc-primary);
      }

      a:hover {
        color: rgba(19, 150, 57, 0.7);
      }

      /* Lock chrome to viewport; main scrolls with reserved header/footer space */
      .mantine-AppShell-root {
        height: 100dvh !important;
        max-height: 100dvh !important;
        overflow: hidden !important;
      }

      .mantine-AppShell-main {
        background-color: #F5F5F5 !important;
        box-sizing: border-box !important;
        /* Scroll area starts below the fixed 80px header so content can never pass under it */
        margin-top: 80px !important;
        height: calc(100dvh - 80px) !important;
        min-height: 0 !important;
        max-height: calc(100dvh - 80px) !important;
        overflow-x: hidden !important;
        overflow-y: auto !important;
        overscroll-behavior: contain;
        display: block !important;
        padding-top: 0.75rem !important;
        padding-bottom: 2.75rem !important;
      }

      /* Compliance dashboard: lock to viewport, no vertical scroll; reserve badge space */
      .mantine-AppShell-root[data-dashboard-fit="true"] .mantine-AppShell-main {
        overflow-y: hidden !important;
        padding-bottom: 2.75rem !important;
      }

      .mantine-AppShell-root[data-dashboard-fit="true"] .page-wrapper-fit {
        height: 100%;
        min-height: 0;
        max-height: 100%;
        overflow: hidden;
        box-sizing: border-box;
        padding-bottom: 0.25rem;
      }

      /* No full footer bar anywhere in the app shell — badge only */
      .mantine-AppShell-footer,
      .app-footer {
        display: none !important;
        height: 0 !important;
        min-height: 0 !important;
        max-height: 0 !important;
        border: none !important;
        padding: 0 !important;
      }

      /* Powered by ZevIQ Ai badge (all app pages) — keep fully above viewport edge */
      .dashboard-dev-badge {
        position: fixed;
        right: 20px;
        bottom: max(12px, env(safe-area-inset-bottom, 0px));
        z-index: 130;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        text-decoration: none;
        font-size: 12px;
        letter-spacing: 0.01em;
        line-height: 1.2;
        padding: 4px 2px;
        pointer-events: auto;
      }

      .dashboard-dev-badge .powered-by {
        color: #94a3b8;
        font-weight: 500;
      }

      .dashboard-dev-badge .zeviq-brand {
        color: #E91E8C;
        font-weight: 700;
      }

      .dashboard-dev-badge:hover .powered-by {
        color: #64748b;
      }

      .dashboard-dev-badge:hover .zeviq-brand {
        color: #c2185b;
      }

      .mantine-AppShell-header {
        position: fixed !important;
        top: 0 !important;
        z-index: 120 !important;
        /* Opaque equivalent of rgba(19,150,57,0.2) over #F5F5F5 so scrolled content never shows through */
        background-color: #C8E2CF !important;
      }

      .mantine-AppShell-navbar {
        position: fixed !important;
        z-index: 110 !important;
      }

      .mantine-AppShell-footer,
      .app-footer {
        position: fixed !important;
        bottom: 0 !important;
        left: 0 !important;
        right: 0 !important;
        top: auto !important;
        height: 44px !important;
        max-height: 44px !important;
        min-height: 44px !important;
        z-index: 120 !important;
        background: #ffffff !important;
        border-top: 1px solid #139639 !important;
        box-shadow: none !important;
        overflow: hidden !important;
      }

      .app-footer .footer-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        height: 100%;
        width: 100%;
        padding: 6px 12px;
        box-sizing: border-box;
      }

      .app-footer .footer-brand {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .app-footer .footer-badge {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: linear-gradient(145deg, #139639 0%, #0e7a2d 100%);
        color: #ffffff;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.02em;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 6px rgba(19, 150, 57, 0.28);
      }

      .app-footer .footer-brand-text {
        display: flex;
        flex-direction: column;
        gap: 0;
        min-width: 0;
      }

      .app-footer .footer-company {
        margin: 0;
        font-size: 10px;
        font-weight: 700;
        line-height: 1.2;
        color: #1f2937;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .app-footer .footer-copy {
        margin: 0;
        font-size: 10px;
        font-weight: 400;
        line-height: 1.2;
        color: #9ca3af;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      @media (max-width: 48em) {
        .app-footer .footer-inner {
          padding: 0 12px;
          gap: 8px;
        }
        .app-footer .footer-dev-label {
          display: none;
        }
      }

      .app-footer .footer-dev {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 10px 6px 12px;
        border-radius: 999px;
        background: rgba(38, 127, 186, 0.06);
        border: 1px solid rgba(38, 127, 186, 0.12);
        text-decoration: none;
        transition: background 0.2s ease, border-color 0.2s ease;
        flex-shrink: 0;
      }

      .app-footer .footer-dev:hover {
        background: rgba(38, 127, 186, 0.1);
        border-color: rgba(38, 127, 186, 0.22);
      }

      .app-footer .footer-dev-label {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #64748b;
      }

      .app-footer .linkedin-link {
        color: #0A66C2 !important;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: #ffffff;
        border: 1px solid rgba(10, 102, 194, 0.18);
        line-height: 1;
        transition: background 0.15s ease, border-color 0.15s ease;
      }

      .app-footer .footer-dev:hover .linkedin-link {
        color: #ffffff !important;
        background: #0A66C2;
        border-color: #0A66C2;
      }

      .app-footer .footer-dev:hover .linkedin-link svg {
        color: #ffffff !important;
        stroke: #ffffff !important;
      }

      .mantine-Card-root,
      .mantine-Paper-root {
        background-color: #E2E1E8;
      }

      .mantine-Button-root[data-variant="filled"] {
        background: #139639 !important;
        background-color: #139639 !important;
        color: #fff !important;
      }

      .mantine-Button-root[data-variant="filled"]:hover {
        background: #0e7a2d !important;
        background-color: #0e7a2d !important;
      }

      /* Ensure primary action labels stay readable even if a theme color is missing */
      .mantine-Button-root[data-variant="filled"] .mantine-Button-label {
        color: #fff !important;
      }

      .mantine-Button-root[data-variant="outline"] {
        color: #267FBA !important;
        border-color: #267FBA !important;
      }

      .mantine-Button-root[data-variant="outline"]:hover {
        background: rgba(38, 127, 186, 0.2) !important;
      }

      .mantine-Button-root[data-disabled="true"] {
        opacity: 0.35;
      }
    `}
  </style>
);

const StaffSearchContext = createContext<{
  searchQuery: string;
  setSearchQuery: (value: string) => void;
}>({ searchQuery: '', setSearchQuery: () => {} });

function AppLayoutInner({ children, searchQuery, onSearch }: { children: React.ReactNode, searchQuery?: string, onSearch?: (val: string) => void }) {
  const staffSearch = useContext(StaffSearchContext);
  const query = searchQuery ?? staffSearch.searchQuery;
  const handleSearch = onSearch ?? staffSearch.setSearchQuery;
  const { collapsed, toggle } = useSidebar();
  const [mobileOpened, setMobileOpened] = useState(false);
  const location = useLocation();
  const dashboardFit =
    location.pathname === '/dashboard' || location.pathname === '/dashboard/';

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  
  return (
    <>
      <AppShell
        header={{ height: 80 }}
        footer={{ height: 0 }}
        navbar={{
          width: { base: 0, sm: collapsed ? 72 : 272 },
          breakpoint: 'sm',
          collapsed: { mobile: true },
        }}
        padding="md"
        data-dashboard-fit={dashboardFit ? 'true' : undefined}
        styles={{
          header: {
            background: '#C8E2CF',
            borderBottom: '1px solid rgba(19, 150, 57, 0.35)',
            boxShadow: '0 4px 15px rgba(19, 150, 57, 0.2)',
          },
          navbar: {
            backgroundColor: '#ffffff',
            borderRight: '1px solid #E5E7EB',
            boxShadow: '4px 0 18px rgba(15, 23, 42, 0.04)',
            overflowX: 'hidden',
            overflowY: 'auto',
          },
          main: {
            backgroundColor: '#F5F5F5',
            overflowX: 'hidden',
            overflowY: dashboardFit ? 'hidden' : 'auto',
            paddingTop: '0.75rem',
            paddingBottom: '2.75rem',
          },
          footer: {
            display: 'none',
            height: 0,
            maxHeight: 0,
          },
        }}
      >
        <AppShell.Header>
          <Group h="100%" px={0} gap={0} style={{ width: '100%' }}>
            <Burger
              opened={mobileOpened}
              onClick={() => setMobileOpened(!mobileOpened)}
              hiddenFrom="sm"
              size="sm"
              color="white"
              ml="sm"
              style={{ flexShrink: 0 }}
            />
            <Box style={{ flex: 1, width: '100%' }}>
              <TopHeader searchQuery={query} onSearch={handleSearch} />
            </Box>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar hiddenFrom="sm">
          {/* Mobile navbar is hidden, we use Drawer instead */}
        </AppShell.Navbar>

        <AppShell.Navbar visibleFrom="sm">
          <Sidebar />
        </AppShell.Navbar>

      <AppShell.Main>
        <PageWrapper>
          {children}
        </PageWrapper>
      </AppShell.Main>

      </AppShell>

      <a
        className="dashboard-dev-badge"
        href="https://zeviqai.co.uk/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Powered by ZevIQ Ai"
      >
        <span className="powered-by">Powered by </span>
        <span className="zeviq-brand">ZevIQ Ai</span>
      </a>

      {/* Mobile Drawer */}
      <Drawer
        opened={mobileOpened}
        onClose={() => setMobileOpened(false)}
        title="Menu"
        padding="md"
        size="280"
        styles={{
          body: {
            padding: 0,
          },
          content: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
          },
        }}
      >
        <Box style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <Sidebar onLinkClick={() => setMobileOpened(false)} hideHeader />
        </Box>
      </Drawer>
    </>
  )
}

function AppLayout({ children, searchQuery, onSearch }: { children: React.ReactNode, searchQuery?: string, onSearch?: (val: string) => void }) {
  return (
    <SidebarProvider>
      <AppLayoutInner searchQuery={searchQuery} onSearch={onSearch}>
        {children}
      </AppLayoutInner>
    </SidebarProvider>
  )
}

const SITE_NAME = 'Lets Care All';

function getPageTitle(pathname: string): string {
  if (pathname === '/') return SITE_NAME;
  if (pathname === '/login') return `Login | ${SITE_NAME}`;
  if (pathname === '/register') return `Register | ${SITE_NAME}`;
  if (pathname === '/forgot-password') return `Forgot Password | ${SITE_NAME}`;
  if (pathname.startsWith('/reference/submit')) return `Reference Submission | ${SITE_NAME}`;
  if (pathname === '/dashboard' || pathname === '/dashboard/') return `Dashboard | ${SITE_NAME}`;
  if (pathname === '/dashboard/staff') return `Staff Directory | ${SITE_NAME}`;
  if (pathname.startsWith('/dashboard/staff/')) return `Staff Profile | ${SITE_NAME}`;
  if (pathname === '/dashboard/me') return `My Profile | ${SITE_NAME}`;
  if (pathname === '/courses') return `Courses | ${SITE_NAME}`;
  if (pathname === '/dashboard/policies') return `Policies | ${SITE_NAME}`;
  if (pathname === '/dashboard/policies/reports') return `Policy Reports | ${SITE_NAME}`;
  if (pathname === '/dashboard/policies/manage') return `Manage Policies | ${SITE_NAME}`;
  if (pathname === '/dashboard/policies/analytics') return `Policy Analytics | ${SITE_NAME}`;
  if (pathname === '/dashboard/references/analytics') return `Reference Analytics | ${SITE_NAME}`;
  if (pathname === '/dashboard/dbs/analytics') return `DBS Analytics | ${SITE_NAME}`;
  if (pathname === '/dashboard/rtw/analytics') return `Right to Work | ${SITE_NAME}`;
  if (pathname === '/dashboard/schedules') return `Schedules | ${SITE_NAME}`;
  if (pathname === '/dashboard/reports/analytics') return `HR Analytics | ${SITE_NAME}`;
  if (pathname === '/settings') return `Settings | ${SITE_NAME}`;
  if (pathname === '/settings/api-tokens') return `API Tokens | ${SITE_NAME}`;
  if (pathname === '/dashboard/backup') return `Database Backup | ${SITE_NAME}`;
  return SITE_NAME;
}

function PageTitleUpdater() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = getPageTitle(pathname);
  }, [pathname]);
  return null;
}

function SearchQueryReset() {
  const { pathname } = useLocation();
  const { setSearchQuery } = useContext(StaffSearchContext);
  const previousPath = useRef(pathname);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    // The directory is the page that uses this query. Clearing on the
    // navigation a real search just triggered would drop it before that
    // page can read it. Every other route change starts from empty.
    if (pathname !== '/dashboard/staff') setSearchQuery('');
  }, [pathname, setSearchQuery]);

  return null;
}

function App() {
  const [searchQuery, setSearchQuery] = useState('');

  // Force interactivity on mount
  useEffect(() => {
    document.body.style.pointerEvents = 'auto';
    document.documentElement.style.pointerEvents = 'auto';
    limitDateYearInput();
  }, []);

  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <GlobalStyles />
      <Notifications position="top-right" zIndex={2000} />
      <BrowserRouter>
        <StaffSearchContext.Provider value={{ searchQuery, setSearchQuery }}>
        <PageTitleUpdater />
        <SearchQueryReset />
        <ErrorBoundary>
        <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          
          {/* Public route for reference submission */}
          <Route path="/reference/submit/:token" element={<ReferenceSubmissionPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={
              <AdminRoute>
                <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                  <DashboardView />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/staff" element={
              <AdminRoute>
                <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                  <StaffDirectoryPage searchQuery={searchQuery} />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/staff/:id" element={
              <AdminRoute>
                <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                  <StaffProfilePage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/training-overview" element={
              <AdminRoute>
                <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                  <TrainingOverviewPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/training-overview/:userId" element={
              <AdminRoute>
                <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                  <TrainingOverviewDetailPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/me" element={
              <AppLayout searchQuery={searchQuery} onSearch={setSearchQuery}>
                <StaffProfilePage />
              </AppLayout>
            } />

            <Route path="/courses" element={
              <AppLayout>
                <CoursesPage />
              </AppLayout>
            } />

            <Route path="/dashboard/policies" element={
              <AppLayout>
                <PoliciesPage />
              </AppLayout>
            } />

            <Route path="/dashboard/policies/reports" element={
              <AdminRoute>
                <AppLayout>
                  <PolicyReportsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/policies/manage" element={
              <AdminRoute>
                <AppLayout>
                  <PoliciesManagePage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/policies/analytics" element={
              <AdminRoute>
                <AppLayout>
                  <PolicyAnalytics />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/references/analytics" element={
              <AdminRoute>
                <AppLayout>
                  <ReferenceAnalyticsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/dbs/analytics" element={
              <AdminRoute>
                <AppLayout>
                  <DbsAnalyticsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/rtw/analytics" element={
              <AdminRoute>
                <AppLayout>
                  <RtwAnalyticsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/schedules" element={
              <AdminRoute>
                <AppLayout>
                  <ScheduledFormsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/reports" element={
              <AdminRoute>
                <AppLayout>
                  <HrReportsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/reports/analytics" element={
              <AdminRoute>
                <AppLayout>
                  <HrAnalyticsPage />
                </AppLayout>
              </AdminRoute>
            } />

            <Route path="/dashboard/audit-logs" element={
              <AuditViewRoute>
                <AppLayout>
                  <AuditLogPage />
                </AppLayout>
              </AuditViewRoute>
            } />

            <Route path="/settings" element={
              <AppLayout>
                <SettingsPage />
              </AppLayout>
            } />

            <Route path="/settings/api-tokens" element={
              <StrictAdminRoute>
                <AppLayout>
                  <ApiTokensPage />
                </AppLayout>
              </StrictAdminRoute>
            } />

            <Route path="/dashboard/backup" element={
              <StrictAdminRoute>
                <AppLayout>
                  <BackupPage />
                </AppLayout>
              </StrictAdminRoute>
            } />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
        </StaffSearchContext.Provider>
      </BrowserRouter>
    </MantineProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

