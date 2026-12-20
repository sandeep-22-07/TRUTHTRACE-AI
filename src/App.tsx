import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HomePage,
  HowItWorksPage,
  ProductPage,
  SecurityPage,
} from './pages/PublicPages.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/AuthPages.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import {
  InvestigationDetailPage,
  InvestigationsListPage,
  NewInvestigationPage,
} from './pages/InvestigationsPages.tsx';
import { DocumentsPage } from './pages/DocumentsPage.tsx';
import { ComparisonPage } from './pages/ComparisonPage.tsx';
import {
  EvidenceExplorerPage,
  SilenceDetectorPage,
  TimelinePage,
} from './pages/SilenceAndExplorerPages.tsx';
import {
  NotificationsPage,
  ReportsPage,
  ReviewCentrePage,
} from './pages/GovernancePages.tsx';
import {
  ProfilePage,
  SecuritySettingsPage,
  SettingsPage,
} from './pages/AccountPages.tsx';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Website */}
      <Route path="/" element={<HomePage />} />
      <Route path="/product" element={<ProductPage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/how-it-works" element={<HowItWorksPage />} />
      <Route path="/security" element={<SecurityPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />

      {/* Authentication */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Protected Application */}
      <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
      <Route path="/app/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/app/investigations" element={<ProtectedRoute><InvestigationsListPage /></ProtectedRoute>} />
      <Route path="/app/investigations/new" element={<ProtectedRoute><NewInvestigationPage /></ProtectedRoute>} />
      <Route path="/app/investigations/:id" element={<ProtectedRoute><InvestigationDetailPage /></ProtectedRoute>} />
      <Route path="/app/documents" element={<ProtectedRoute><DocumentsPage /></ProtectedRoute>} />
      <Route path="/app/comparison" element={<ProtectedRoute><ComparisonPage /></ProtectedRoute>} />
      <Route path="/app/silence" element={<ProtectedRoute><SilenceDetectorPage /></ProtectedRoute>} />
      <Route path="/app/timeline" element={<ProtectedRoute><TimelinePage /></ProtectedRoute>} />
      <Route path="/app/explorer" element={<ProtectedRoute><EvidenceExplorerPage /></ProtectedRoute>} />
      <Route path="/app/reviews" element={<ProtectedRoute><ReviewCentrePage /></ProtectedRoute>} />
      <Route path="/app/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
      <Route path="/app/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/app/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/app/security-settings" element={<ProtectedRoute><SecuritySettingsPage /></ProtectedRoute>} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
