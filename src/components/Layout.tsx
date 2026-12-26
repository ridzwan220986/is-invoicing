import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3,
  Building2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getInitials } from '../lib/format'

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/quotations': 'Quotations',
  '/invoices': 'Invoices',
  '/receipts': 'Payment Receipts',
  '/clients': 'Clients',
  '/reports': 'Reports',
  '/users': 'Users & Settings',
}

export function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="2.5" width="12" height="17" rx="2.5" stroke="#34D399" strokeWidth="1.9" />
        <path d="M7.5 8h5M7.5 12h5M7.5 15.5h3" stroke="#E8EFED" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="17.5" cy="17.5" r="4.5" fill="#10B981" />
        <path d="M15.6 17.5l1.3 1.3 2.5-2.6" stroke="#06211B" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { profile, organization, signOut } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Is Invoicing'

  const closeSidebar = () => setSidebarOpen(false)

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={closeSidebar}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <BrandMark />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-name">Is Invoicing</div>
            <div className="brand-sub">{organization?.name || 'Workspace'}</div>
          </div>
          <button
            type="button"
            className="sidebar-signout"
            style={{ display: sidebarOpen ? 'flex' : 'none' }}
            onClick={closeSidebar}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/quotations" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <FileSpreadsheet size={18} />
            <span>Quotations</span>
          </NavLink>
          <NavLink to="/invoices" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <FileText size={18} />
            <span>Invoices</span>
          </NavLink>
          <NavLink to="/receipts" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <ReceiptText size={18} />
            <span>Receipts</span>
          </NavLink>

          <div className="nav-section-label">Management</div>
          <NavLink to="/clients" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <Building2 size={18} />
            <span>Clients</span>
          </NavLink>
          <NavLink to="/reports" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <BarChart3 size={18} />
            <span>Reports</span>
          </NavLink>
          <NavLink to="/users" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} onClick={closeSidebar}>
            <Users size={18} />
            <span>Users &amp; Settings</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar">{getInitials(profile?.full_name || profile?.email)}</div>
            <div className="user-meta">
              <div className="user-meta-name">{profile?.full_name || 'User'}</div>
              <div className="user-meta-role">{profile?.role || 'Member'}</div>
            </div>
            <button
              type="button"
              id="btn-sign-out"
              className="sidebar-signout"
              onClick={() => void signOut()}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div className="topbar-title">{pageTitle}</div>
          </div>
          <div className="topbar-actions">
            {organization?.currency && (
              <span className="role-chip">{organization.currency} ({organization.currency_symbol})</span>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  )
}
