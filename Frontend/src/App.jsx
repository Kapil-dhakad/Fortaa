import { BrowserRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import './index.css';

// Route-level Code Splitting for Ultra-Fast Mobile & Desktop Page Loads
const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const LandingDirectoryPage = lazy(() => import('./pages/landing/LandingDirectoryPage'));
const LoginPage = lazy(() => import('./pages/user/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/user/ForgotPasswordPage'));
const SignUpPage = lazy(() => import('./pages/user/SignUpPage'));
const UserDashboard = lazy(() => import('./pages/user/UserDashboard'));
const ReelsPage = lazy(() => import('./pages/user/ReelsPage'));
const ProfilePage = lazy(() => import('./pages/user/ProfilePage'));
const CompleteProfilePage = lazy(() => import('./pages/user/CompleteProfilePage'));
const AllPostsPage = lazy(() => import('./pages/user/AllPostsPage'));
const MessagesPage = lazy(() => import('./pages/user/MessagesPage'));
const FollowingPage = lazy(() => import('./pages/user/FollowingPage'));
const LeadersPage = lazy(() => import('./pages/user/LeadersPage'));
const LeaderProfilePage = lazy(() => import('./pages/user/LeaderProfilePage'));
const OpportunitiesPage = lazy(() => import('./pages/user/OpportunitiesPage'));
const OpportunityDetailPage = lazy(() => import('./pages/user/OpportunityDetailPage'));
const ServicesPage = lazy(() => import('./pages/user/ServicesPage'));
const CompaniesPage = lazy(() => import('./pages/user/CompaniesPage'));
const CompanyDetailPage = lazy(() => import('./pages/user/CompanyDetailPage'));
const ServiceProviderProfilePage = lazy(() => import('./pages/user/ServiceProviderProfilePage'));
const ServiceOfferingDetailPage = lazy(() => import('./pages/user/ServiceOfferingDetailPage'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUserDashboard = lazy(() => import('./pages/admin/AdminUserDashboard'));
const AdminLeaderManagement = lazy(() => import('./pages/admin/AdminLeaderManagement'));
const AdminOpportunityManagement = lazy(() => import('./pages/admin/AdminOpportunityManagement'));
const AdminServiceManagement = lazy(() => import('./pages/admin/AdminServiceManagement'));
const AdminBlogManagement = lazy(() => import('./pages/admin/AdminBlogManagement'));
const AdminMessagesPage = lazy(() => import('./pages/admin/AdminMessagesPage'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const PromotionsPage = lazy(() => import('./pages/user/PromotionsPage'));
const SettingsPage = lazy(() => import('./pages/user/SettingsPage'));
const GroupsPage = lazy(() => import('./pages/user/GroupsPage'));
const NotificationsPage = lazy(() => import('./pages/user/NotificationsPage'));
const SupportChatPage = lazy(() => import('./pages/user/SupportChatPage'));
const ReferAndEarnPage = lazy(() => import('./pages/user/ReferAndEarnPage'));
const LegalPage = lazy(() => import('./pages/legal/LegalPage'));
const DeleteAccountPage = lazy(() => import('./pages/legal/DeleteAccountPage'));
const ArticlesHubPage = lazy(() => import('./pages/resources/ArticlesHubPage'));
const FaqHelpPage = lazy(() => import('./pages/resources/FaqHelpPage'));

function PageLoader() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '80vh',
      flexDirection: 'column',
      gap: '14px',
      background: '#FAF8FD',
    }}>
      <div style={{
        width: '38px',
        height: '38px',
        border: '3.5px solid #EDE8F5',
        borderTopColor: '#8637EF',
        borderRadius: '50%',
        animation: 'fortaaSpin 0.75s linear infinite',
      }} />
      <span style={{ fontSize: '13px', color: '#6326AE', fontWeight: 600, letterSpacing: '0.02em' }}>
        Loading Fortaa...
      </span>
      <style>{`@keyframes fortaaSpin { 100% { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function ProtectedRoute({ children }) {
  const location = useLocation();
  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('fortaa_user') || 'null');
  } catch {
    user = null;
  }
  const isAuth = Boolean(user && (user.id || user.email));

  if (!isAuth) {
    const redirect = encodeURIComponent(location.pathname + location.search + location.hash);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return children;
}

function AdminProtectedRoute({ children }) {
  let admin = null;
  try {
    admin = JSON.parse(localStorage.getItem('fortaa_admin') || 'null');
  } catch {
    admin = null;
  }
  const isAdmin = Boolean(admin && admin.role === 'admin');

  if (!isAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      {/* Toast popups temporarily commented out for smooth Instagram/LinkedIn style experience
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: {
            background: '#ffffff',
            color: '#1f2937',
            borderRadius: '12px',
            padding: '10px 14px',
            boxShadow: '0 10px 25px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
            border: '1px solid #E5E7EB',
            fontSize: '14px',
            fontWeight: '500',
          },
          success: {
            iconTheme: {
              primary: '#6D28D9',
              secondary: '#ffffff',
            },
          },
          error: {
            iconTheme: {
              primary: '#EF4444',
              secondary: '#ffffff',
            },
          },
        }}
      >
        {(t) => (
          <ToastBar toast={t}>
            {({ icon, message }) => (
              <>
                {icon}
                {message}
                {t.type !== 'loading' && (
                  <button
                    type="button"
                    onClick={() => toast.dismiss(t.id)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: '2px 4px 2px 8px',
                      marginLeft: '10px',
                      color: '#9CA3AF',
                      fontSize: '15px',
                      fontWeight: '700',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '4px',
                      lineHeight: 1,
                      transition: 'color 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = '#111827')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = '#9CA3AF')}
                    title="Dismiss"
                    aria-label="Close notification"
                  >
                    ✕
                  </button>
                )}
              </>
            )}
          </ToastBar>
        )}
      </Toaster>
      */}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/directory" element={<LandingDirectoryPage />} />
          <Route path="/directory/:type" element={<LandingDirectoryPage />} />
          <Route path="/about" element={<LegalPage docKey="about" />} />
          <Route path="/terms" element={<LegalPage docKey="terms" />} />
          <Route path="/terms-and-conditions" element={<LegalPage docKey="terms" />} />
          <Route path="/child-safety" element={<LegalPage docKey="childSafety" />} />
          <Route path="/child-safety-standards" element={<LegalPage docKey="childSafety" />} />
          <Route path="/privacy-policy" element={<LegalPage docKey="privacy" />} />
          <Route path="/privacy" element={<LegalPage docKey="privacy" />} />
          <Route path="/cookie-policy" element={<LegalPage docKey="cookie" />} />
          <Route path="/refund-policy" element={<LegalPage docKey="refund" />} />
          <Route path="/refund-and-cancellation" element={<LegalPage docKey="refund" />} />
          <Route path="/disclaimer" element={<LegalPage docKey="disclaimer" />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route path="/articles" element={<ArticlesHubPage mode="articles" />} />
          <Route path="/articles/:slug" element={<ArticlesHubPage mode="articles" />} />
          <Route path="/guides" element={<ArticlesHubPage mode="guides" />} />
          <Route path="/resources" element={<ArticlesHubPage mode="articles" />} />
          <Route path="/success-stories" element={<ArticlesHubPage mode="stories" />} />
          <Route path="/events" element={<ArticlesHubPage mode="events" />} />
          <Route path="/faq" element={<FaqHelpPage />} />
          <Route path="/faqs" element={<FaqHelpPage />} />
          <Route path="/help" element={<FaqHelpPage />} />
          <Route path="/help-center" element={<FaqHelpPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/complete-profile" element={<ProtectedRoute><CompleteProfilePage /></ProtectedRoute>} />
          <Route path="/all-posts" element={<ProtectedRoute><AllPostsPage /></ProtectedRoute>} />
          <Route path="/following" element={<ProtectedRoute><FollowingPage /></ProtectedRoute>} />
          <Route path="/leaders" element={<ProtectedRoute><LeadersPage /></ProtectedRoute>} />
          <Route path="/leaders/:id" element={<ProtectedRoute><LeaderProfilePage /></ProtectedRoute>} />
          <Route path="/leader/:id" element={<ProtectedRoute><LeaderProfilePage /></ProtectedRoute>} />
          <Route path="/leader-profile" element={<ProtectedRoute><LeaderProfilePage /></ProtectedRoute>} />
          <Route path="/network" element={<ProtectedRoute><LeadersPage /></ProtectedRoute>} />
          <Route path="/messages" element={<ProtectedRoute><MessagesPage /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/promotions" element={<ProtectedRoute><PromotionsPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="/support" element={<ProtectedRoute><SupportChatPage /></ProtectedRoute>} />
          <Route path="/refer-and-earn" element={<ProtectedRoute><ReferAndEarnPage /></ProtectedRoute>} />
          <Route path="/invite" element={<Navigate to="/refer-and-earn" replace />} />
          <Route path="/groups" element={<ProtectedRoute><GroupsPage /></ProtectedRoute>} />
          <Route path="/opportunities" element={<ProtectedRoute><OpportunitiesPage /></ProtectedRoute>} />
          <Route path="/opportunities/:id" element={<ProtectedRoute><OpportunityDetailPage /></ProtectedRoute>} />
          <Route path="/opportunity" element={<Navigate to="/opportunities" replace />} />
          <Route path="/services" element={<ProtectedRoute><ServicesPage /></ProtectedRoute>} />
          <Route path="/companies" element={<ProtectedRoute><CompaniesPage initialView="all" /></ProtectedRoute>} />
          <Route path="/companies/my" element={<ProtectedRoute><CompaniesPage initialView="my" /></ProtectedRoute>} />
          <Route path="/companies/create" element={<ProtectedRoute><CompaniesPage initialView="create" /></ProtectedRoute>} />
          <Route path="/companies/:id" element={<ProtectedRoute><CompanyDetailPage /></ProtectedRoute>} />
          <Route path="/services/provider/:id" element={<ProtectedRoute><ServiceProviderProfilePage /></ProtectedRoute>} />
          <Route path="/services/offering/:providerId/:offeringId" element={<ProtectedRoute><ServiceOfferingDetailPage /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><UserDashboard /></ProtectedRoute>} />
          <Route path="/reels" element={<ProtectedRoute><ReelsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/dashboard/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/dashboard" element={<AdminProtectedRoute><AdminDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/users" element={<AdminProtectedRoute><AdminUserDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/user-dashboard" element={<AdminProtectedRoute><AdminUserDashboard /></AdminProtectedRoute>} />
          <Route path="/admin/leaders" element={<AdminProtectedRoute><AdminLeaderManagement /></AdminProtectedRoute>} />
          <Route path="/admin/opportunities" element={<AdminProtectedRoute><AdminOpportunityManagement /></AdminProtectedRoute>} />
          <Route path="/admin/services" element={<AdminProtectedRoute><AdminServiceManagement /></AdminProtectedRoute>} />
          <Route path="/admin/blogs" element={<AdminProtectedRoute><AdminBlogManagement /></AdminProtectedRoute>} />
          <Route path="/admin/messages" element={<AdminProtectedRoute><AdminMessagesPage /></AdminProtectedRoute>} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
