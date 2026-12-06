import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { EmailGeneratorPage } from './pages/EmailGeneratorPage';
import { EmailResearchPage } from './pages/EmailResearchPage';
import { FounderProfilePage } from './pages/FounderProfilePage';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { OutreachPage } from './pages/OutreachPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { StartupDatabasePage } from './pages/StartupDatabasePage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />

            <Route
              path="/app/onboarding"
              element={
                <ProtectedRoute>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/discover"
              element={
                <ProtectedRoute>
                  <DiscoveryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/founders/:id"
              element={
                <ProtectedRoute>
                  <FounderProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/emails/new"
              element={
                <ProtectedRoute>
                  <EmailGeneratorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/outreach"
              element={
                <ProtectedRoute>
                  <OutreachPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/database"
              element={
                <ProtectedRoute>
                  <StartupDatabasePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/email-research"
              element={
                <ProtectedRoute>
                  <EmailResearchPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/app/profile"
              element={
                <ProtectedRoute>
                  <ProfileSettingsPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
