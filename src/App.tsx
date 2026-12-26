import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './components/Toast'
import { Layout } from './components/Layout'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { QuotationsPage } from './pages/QuotationsPage'
import { InvoicesPage } from './pages/InvoicesPage'
import { ReceiptsPage } from './pages/ReceiptsPage'
import { ClientsPage } from './pages/ClientsPage'
import { ReportsPage } from './pages/ReportsPage'
import { UsersPage } from './pages/UsersPage'

function AppRoutes() {
  const { user, profile, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="spinner-screen">
        <div className="spinner" />
        <div style={{ fontSize: 13.5, fontWeight: 500 }}>Loading Is Invoicing...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<AuthPage />} />
      </Routes>
    )
  }

  if (profile && !profile.is_active) {
    return (
      <div className="spinner-screen" style={{ padding: 24, textAlign: 'center' }}>
        <div className="card card-padded" style={{ maxWidth: 420 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Account Deactivated</h2>
          <p style={{ color: 'var(--ink-muted)', marginTop: 8, marginBottom: 18 }}>
            Your workspace access has been paused by an administrator. Please contact your team admin to reactivate your account.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => void signOut()}>
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/quotations" element={<QuotationsPage />} />
        <Route path="/invoices" element={<InvoicesPage />} />
        <Route path="/receipts" element={<ReceiptsPage />} />
        <Route path="/clients" element={<ClientsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
