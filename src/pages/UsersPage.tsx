import { useCallback, useEffect, useState } from 'react'
import { Building2, Copy, Save, Trash2, UserPlus, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Modal } from '../components/Modal'
import { StatusBadge } from '../components/StatusBadge'
import { supabase } from '../lib/supabase'
import { formatDate, getInitials } from '../lib/format'
import type { Profile, UserInvite, UserRole } from '../types/database'

export function UsersPage() {
  const { organization, profile, isAdmin, refreshProfile } = useAuth()
  const { notify } = useToast()

  const [tab, setTab] = useState<'team' | 'company' | 'account'>('team')
  const [members, setMembers] = useState<Profile[]>([])
  const [invites, setInvites] = useState<UserInvite[]>([])
  const [loading, setLoading] = useState(true)

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteForm, setInviteForm] = useState({ full_name: '', email: '', role: 'staff' as UserRole })
  const [inviting, setInviting] = useState(false)

  // Company form
  const [orgForm, setOrgForm] = useState({
    name: '',
    registration_no: '',
    address: '',
    phone: '',
    email: '',
    website: '',
    bank_name: '',
    bank_account_name: '',
    bank_account_no: '',
    currency: 'MYR',
    currency_symbol: 'RM',
    default_tax_label: 'SST',
    default_tax_rate: 0,
    quotation_prefix: 'QT',
    invoice_prefix: 'INV',
    receipt_prefix: 'RCP',
    payment_terms: '',
  })
  const [savingOrg, setSavingOrg] = useState(false)

  // Profile form
  const [myForm, setMyForm] = useState({ full_name: '', phone: '' })
  const [savingMe, setSavingMe] = useState(false)

  const loadTeam = useCallback(async () => {
    setLoading(true)
    const [memRes, invRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      isAdmin
        ? supabase.from('user_invites').select('*').order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ])
    setMembers((memRes.data as Profile[]) ?? [])
    setInvites((invRes.data as UserInvite[]) ?? [])
    setLoading(false)
  }, [isAdmin])

  useEffect(() => {
    void loadTeam()
  }, [loadTeam])

  useEffect(() => {
    if (organization) {
      setOrgForm({
        name: organization.name || '',
        registration_no: organization.registration_no || '',
        address: organization.address || '',
        phone: organization.phone || '',
        email: organization.email || '',
        website: organization.website || '',
        bank_name: organization.bank_name || '',
        bank_account_name: organization.bank_account_name || '',
        bank_account_no: organization.bank_account_no || '',
        currency: organization.currency || 'MYR',
        currency_symbol: organization.currency_symbol || 'RM',
        default_tax_label: organization.default_tax_label || 'SST',
        default_tax_rate: Number(organization.default_tax_rate ?? 0),
        quotation_prefix: organization.quotation_prefix || 'QT',
        invoice_prefix: organization.invoice_prefix || 'INV',
        receipt_prefix: organization.receipt_prefix || 'RCP',
        payment_terms: organization.payment_terms || '',
      })
    }
  }, [organization])

  useEffect(() => {
    if (profile) {
      setMyForm({ full_name: profile.full_name || '', phone: profile.phone || '' })
    }
  }, [profile])

  const handleRoleChange = async (member: Profile, role: UserRole) => {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', member.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify(`Updated ${member.full_name}'s role to ${role}.`)
    await loadTeam()
    if (member.id === profile?.id) await refreshProfile()
  }

  const handleToggleActive = async (member: Profile) => {
    if (member.id === profile?.id) {
      notify('You cannot deactivate your own account.', 'error')
      return
    }
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: !member.is_active })
      .eq('id', member.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify(`${member.full_name} marked as ${!member.is_active ? 'active' : 'inactive'}.`)
    await loadTeam()
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!organization?.id || !profile?.id) return
    setInviting(true)
    try {
      const { error } = await supabase.from('user_invites').insert({
        organization_id: organization.id,
        full_name: inviteForm.full_name.trim(),
        email: inviteForm.email.trim().toLowerCase(),
        role: inviteForm.role,
        status: 'pending',
        invited_by: profile.id,
      })
      if (error) throw error
      notify('Invitation created. Share the registration link with your team member.')
      setInviteOpen(false)
      setInviteForm({ full_name: '', email: '', role: 'staff' })
      await loadTeam()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to invite user.', 'error')
    } finally {
      setInviting(false)
    }
  }

  const copyInviteLink = async (email: string) => {
    const url = `${window.location.origin}/?mode=register&email=${encodeURIComponent(email)}`
    try {
      await navigator.clipboard.writeText(url)
      notify('Registration link copied to clipboard.')
    } catch {
      notify(url)
    }
  }

  const revokeInvite = async (inv: UserInvite) => {
    const { error } = await supabase.from('user_invites').delete().eq('id', inv.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify('Invitation removed.')
    await loadTeam()
  }

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!organization?.id || !isAdmin) return
    setSavingOrg(true)
    try {
      const { error } = await supabase
        .from('organizations')
        .update({
          name: orgForm.name.trim() || organization.name,
          registration_no: orgForm.registration_no.trim() || null,
          address: orgForm.address.trim() || null,
          phone: orgForm.phone.trim() || null,
          email: orgForm.email.trim() || null,
          website: orgForm.website.trim() || null,
          bank_name: orgForm.bank_name.trim() || null,
          bank_account_name: orgForm.bank_account_name.trim() || null,
          bank_account_no: orgForm.bank_account_no.trim() || null,
          currency: orgForm.currency.trim() || 'MYR',
          currency_symbol: orgForm.currency_symbol.trim() || 'RM',
          default_tax_label: orgForm.default_tax_label.trim() || 'SST',
          default_tax_rate: Number(orgForm.default_tax_rate) || 0,
          quotation_prefix: orgForm.quotation_prefix.trim().toUpperCase() || 'QT',
          invoice_prefix: orgForm.invoice_prefix.trim().toUpperCase() || 'INV',
          receipt_prefix: orgForm.receipt_prefix.trim().toUpperCase() || 'RCP',
          payment_terms: orgForm.payment_terms.trim(),
        })
        .eq('id', organization.id)
      if (error) throw error
      await refreshProfile()
      notify('Company & PDF settings saved.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'error')
    } finally {
      setSavingOrg(false)
    }
  }

  const handleSaveMe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile?.id) return
    setSavingMe(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: myForm.full_name.trim() || profile.full_name,
          phone: myForm.phone.trim() || null,
        })
        .eq('id', profile.id)
      if (error) throw error
      await refreshProfile()
      notify('Your profile has been updated.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update profile.', 'error')
    } finally {
      setSavingMe(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Users &amp; Settings</h1>
          <p className="page-subtitle">Manage team access roles, pending invites, and PDF company branding</p>
        </div>
        {tab === 'team' && isAdmin && (
          <button type="button" className="btn btn-primary" onClick={() => setInviteOpen(true)}>
            <UserPlus size={16} /> Invite User
          </button>
        )}
      </div>

      <div className="tabs" role="tablist">
        <button type="button" className={`tab-btn ${tab === 'team' ? 'active' : ''}`} onClick={() => setTab('team')}>
          <Users size={15} /> User Management
        </button>
        <button type="button" className={`tab-btn ${tab === 'company' ? 'active' : ''}`} onClick={() => setTab('company')}>
          <Building2 size={15} /> Company &amp; PDF
        </button>
        <button type="button" className={`tab-btn ${tab === 'account' ? 'active' : ''}`} onClick={() => setTab('account')}>
          My Profile
        </button>
      </div>

      {tab === 'team' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">Workspace Members</div>
                <div className="card-desc">
                  Admin has full settings &amp; user control • Staff creates documents &amp; receipts • Viewer is read-only
                </div>
              </div>
              <span className="role-chip">{members.length} member{members.length === 1 ? '' : 's'}</span>
            </div>
            {loading ? (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading team...</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Joined</th>
                      {isAdmin && <th className="text-right">Access</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="avatar avatar-light">{getInitials(m.full_name)}</div>
                            <div>
                              <div className="cell-primary">
                                {m.full_name} {m.id === profile?.id && <span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>(You)</span>}
                              </div>
                              <div className="cell-sub">{m.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          {isAdmin && m.id !== profile?.id ? (
                            <select
                              className="select"
                              style={{ width: 120, padding: '5px 8px', fontSize: 12.5 }}
                              value={m.role}
                              onChange={(e) => void handleRoleChange(m, e.target.value as UserRole)}
                            >
                              <option value="admin">Admin</option>
                              <option value="staff">Staff</option>
                              <option value="viewer">Viewer</option>
                            </select>
                          ) : (
                            <span className={`role-chip ${m.role === 'admin' ? 'admin' : ''}`}>{m.role}</span>
                          )}
                        </td>
                        <td>
                          <StatusBadge status={m.is_active ? 'active' : 'inactive'} />
                        </td>
                        <td>{formatDate(m.created_at)}</td>
                        {isAdmin && (
                          <td className="text-right">
                            {m.id !== profile?.id && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void handleToggleActive(m)}
                              >
                                {m.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Pending Invitations</div>
                  <div className="card-desc">
                    When an invited email registers via the Sign Up page, they automatically join your workspace with the assigned role.
                  </div>
                </div>
              </div>
              {invites.length === 0 ? (
                <div className="empty-state" style={{ padding: '32px 18px' }}>
                  <p style={{ marginBottom: 0 }}>No pending invitations yet. Click "Invite User" to add staff or viewers.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Assigned Role</th>
                        <th>Status</th>
                        <th>Invited</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invites.map((inv) => (
                        <tr key={inv.id}>
                          <td className="cell-primary">{inv.full_name}</td>
                          <td>{inv.email}</td>
                          <td><span className={`role-chip ${inv.role === 'admin' ? 'admin' : ''}`}>{inv.role}</span></td>
                          <td><StatusBadge status={inv.status} /></td>
                          <td>{formatDate(inv.created_at)}</td>
                          <td className="text-right">
                            <div className="row-actions">
                              {inv.status === 'pending' && (
                                <button
                                  type="button"
                                  className="btn btn-soft btn-sm"
                                  onClick={() => void copyInviteLink(inv.email)}
                                >
                                  <Copy size={13} /> Copy Link
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Delete invite"
                                onClick={() => void revokeInvite(inv)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'company' && (
        <div className="card card-padded">
          <form onSubmit={handleSaveOrg} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {!isAdmin && (
              <div className="alert-box alert-info">
                Only workspace admins can edit company profile, bank details, and numbering prefixes.
              </div>
            )}
            <div className="form-grid">
              <div className="field">
                <label htmlFor="org-name">Company / Business Name *</label>
                <input
                  id="org-name"
                  className="input"
                  value={orgForm.name}
                  disabled={!isAdmin}
                  onChange={(e) => setOrgForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="org-reg">SSM / Registration No.</label>
                <input
                  id="org-reg"
                  className="input"
                  placeholder="e.g. 202401038492 (1584339-K)"
                  value={orgForm.registration_no}
                  disabled={!isAdmin}
                  onChange={(e) => setOrgForm((p) => ({ ...p, registration_no: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="org-email">Business Email</label>
                <input
                  id="org-email"
                  type="email"
                  className="input"
                  value={orgForm.email}
                  disabled={!isAdmin}
                  onChange={(e) => setOrgForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="org-phone">Phone</label>
                <input
                  id="org-phone"
                  className="input"
                  value={orgForm.phone}
                  disabled={!isAdmin}
                  onChange={(e) => setOrgForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="org-web">Website</label>
                <input
                  id="org-web"
                  className="input"
                  placeholder="https://example.my"
                  value={orgForm.website}
                  disabled={!isAdmin}
                  onChange={(e) => setOrgForm((p) => ({ ...p, website: e.target.value }))}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="org-address">Business Address (Printed on PDFs)</label>
              <textarea
                id="org-address"
                className="textarea"
                value={orgForm.address}
                disabled={!isAdmin}
                onChange={(e) => setOrgForm((p) => ({ ...p, address: e.target.value }))}
              />
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Bank / Payment Details (Printed on Invoices)</h3>
              <div className="form-grid-3">
                <div className="field">
                  <label htmlFor="org-bank">Bank Name</label>
                  <input
                    id="org-bank"
                    className="input"
                    placeholder="e.g. Maybank Islamic"
                    value={orgForm.bank_name}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, bank_name: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-bank-name">Account Holder Name</label>
                  <input
                    id="org-bank-name"
                    className="input"
                    value={orgForm.bank_account_name}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, bank_account_name: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-bank-no">Account Number</label>
                  <input
                    id="org-bank-no"
                    className="input mono"
                    value={orgForm.bank_account_no}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, bank_account_no: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Tax, Currency &amp; Document Prefixes</h3>
              <div className="form-grid-3">
                <div className="field">
                  <label htmlFor="org-currency">Currency Code</label>
                  <input
                    id="org-currency"
                    className="input"
                    value={orgForm.currency}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, currency: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-symbol">Currency Symbol</label>
                  <input
                    id="org-symbol"
                    className="input"
                    value={orgForm.currency_symbol}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, currency_symbol: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-tax-rate">Default Tax ({orgForm.default_tax_label}) %</label>
                  <input
                    id="org-tax-rate"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    className="input tabular"
                    value={orgForm.default_tax_rate}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, default_tax_rate: Number(e.target.value) }))}
                  />
                </div>
              </div>
              <div className="form-grid-3" style={{ marginTop: 14 }}>
                <div className="field">
                  <label htmlFor="org-qt-prefix">Quotation Prefix</label>
                  <input
                    id="org-qt-prefix"
                    className="input mono"
                    value={orgForm.quotation_prefix}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, quotation_prefix: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-inv-prefix">Invoice Prefix</label>
                  <input
                    id="org-inv-prefix"
                    className="input mono"
                    value={orgForm.invoice_prefix}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, invoice_prefix: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="org-rcp-prefix">Receipt Prefix</label>
                  <input
                    id="org-rcp-prefix"
                    className="input mono"
                    value={orgForm.receipt_prefix}
                    disabled={!isAdmin}
                    onChange={(e) => setOrgForm((p) => ({ ...p, receipt_prefix: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="org-terms">Default Payment Terms</label>
              <textarea
                id="org-terms"
                className="textarea"
                value={orgForm.payment_terms}
                disabled={!isAdmin}
                onChange={(e) => setOrgForm((p) => ({ ...p, payment_terms: e.target.value }))}
              />
            </div>

            {isAdmin && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={savingOrg}>
                  <Save size={15} /> {savingOrg ? 'Saving...' : 'Save Company Settings'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {tab === 'account' && (
        <div className="card card-padded" style={{ maxWidth: 560 }}>
          <form onSubmit={handleSaveMe} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
              <div className="avatar avatar-light" style={{ width: 44, height: 44, fontSize: 15 }}>
                {getInitials(profile?.full_name)}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{profile?.full_name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>{profile?.email}</div>
              </div>
            </div>
            <div className="field">
              <label htmlFor="me-name">Full Name</label>
              <input
                id="me-name"
                className="input"
                value={myForm.full_name}
                onChange={(e) => setMyForm((p) => ({ ...p, full_name: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="me-phone">Phone Number</label>
              <input
                id="me-phone"
                className="input"
                placeholder="+60 12-345 6789"
                value={myForm.phone}
                onChange={(e) => setMyForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Workspace Role</label>
              <div>
                <span className={`role-chip ${profile?.role === 'admin' ? 'admin' : ''}`}>{profile?.role}</span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
              <button type="submit" className="btn btn-primary" disabled={savingMe}>
                <Save size={15} /> {savingMe ? 'Saving...' : 'Update Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      <Modal
        open={inviteOpen}
        title="Invite Team Member"
        onClose={() => setInviteOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="invite-form" className="btn btn-primary" disabled={inviting}>
              {inviting ? 'Inviting...' : 'Create Invite'}
            </button>
          </>
        }
      >
        <form id="invite-form" onSubmit={handleInvite} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="alert-box alert-info">
            After creating this invite, share the copied registration link. When they register with this exact email, they join your workspace automatically.
          </div>
          <div className="field">
            <label htmlFor="inv-full-name">Full Name *</label>
            <input
              id="inv-full-name"
              className="input"
              placeholder="e.g. Aina Sofea"
              value={inviteForm.full_name}
              onChange={(e) => setInviteForm((p) => ({ ...p, full_name: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="inv-email">Email Address *</label>
            <input
              id="inv-email"
              type="email"
              className="input"
              placeholder="aina@company.my"
              value={inviteForm.email}
              onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="inv-role">Role</label>
            <select
              id="inv-role"
              className="select"
              value={inviteForm.role}
              onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value as UserRole }))}
            >
              <option value="staff">Staff (Create &amp; edit invoices, quotes, receipts)</option>
              <option value="viewer">Viewer (Read-only dashboard &amp; reports)</option>
              <option value="admin">Admin (Full access including user &amp; company settings)</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  )
}
