import { useCallback, useEffect, useMemo, useState } from 'react'
import { Building2, Edit2, Plus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Modal } from '../components/Modal'
import { supabase } from '../lib/supabase'
import { formatMoney } from '../lib/format'
import type { Client, Invoice } from '../types/database'

interface ClientForm {
  name: string
  company_name: string
  email: string
  phone: string
  address: string
  registration_no: string
  notes: string
}

const EMPTY_CLIENT: ClientForm = {
  name: '',
  company_name: '',
  email: '',
  phone: '',
  address: '',
  registration_no: '',
  notes: '',
}

export function ClientsPage() {
  const { organization, user, canWrite } = useAuth()
  const { notify } = useToast()

  const [clients, setClients] = useState<Client[]>([])
  const [invoices, setInvoices] = useState<Pick<Invoice, 'client_id' | 'total_amount' | 'paid_amount' | 'status'>[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ClientForm>(EMPTY_CLIENT)
  const [saving, setSaving] = useState(false)

  const loadClients = useCallback(async () => {
    setLoading(true)
    const [cRes, iRes] = await Promise.all([
      supabase.from('clients').select('*').order('created_at', { ascending: false }),
      supabase.from('invoices').select('client_id, total_amount, paid_amount, status'),
    ])
    setClients((cRes.data as Client[]) ?? [])
    setInvoices((iRes.data as Pick<Invoice, 'client_id' | 'total_amount' | 'paid_amount' | 'status'>[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadClients()
  }, [loadClients])

  const statsMap = useMemo(() => {
    const map = new Map<string, { invoiced: number; paid: number; count: number }>()
    invoices.forEach((inv) => {
      if (!inv.client_id || inv.status === 'cancelled') return
      const curr = map.get(inv.client_id) ?? { invoiced: 0, paid: 0, count: 0 }
      curr.invoiced += Number(inv.total_amount)
      curr.paid += Number(inv.paid_amount)
      curr.count += 1
      map.set(inv.client_id, curr)
    })
    return map
  }, [invoices])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter((c) =>
      [c.name, c.company_name, c.email, c.phone].some((v) => v?.toLowerCase().includes(q))
    )
  }, [clients, search])

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_CLIENT)
    setModalOpen(true)
  }

  const openEdit = (c: Client) => {
    setEditingId(c.id)
    setForm({
      name: c.name,
      company_name: c.company_name || '',
      email: c.email || '',
      phone: c.phone || '',
      address: c.address || '',
      registration_no: c.registration_no || '',
      notes: c.notes || '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!organization?.id || !form.name.trim()) return
    setSaving(true)
    try {
      const payload = {
        organization_id: organization.id,
        name: form.name.trim(),
        company_name: form.company_name.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        registration_no: form.registration_no.trim() || null,
        notes: form.notes.trim() || null,
      }
      if (editingId) {
        const { error } = await supabase.from('clients').update(payload).eq('id', editingId)
        if (error) throw error
        notify('Client updated.')
      } else {
        const { error } = await supabase.from('clients').insert({ ...payload, created_by: user?.id ?? null })
        if (error) throw error
        notify('Client added.')
      }
      setModalOpen(false)
      await loadClients()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save client.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (c: Client) => {
    if (!window.confirm(`Delete client "${c.company_name || c.name}"? Existing invoices keep their client details snapshot.`)) {
      return
    }
    const { error } = await supabase.from('clients').delete().eq('id', c.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify('Client deleted.')
    await loadClients()
  }

  const symbol = organization?.currency_symbol || 'RM'

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Clients</h1>
          <p className="page-subtitle">Saved customer directory for quick quotations and invoicing</p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Client
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder="Search client name, company, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            {filtered.length} client{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading clients...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Building2 size={22} /></div>
            <h3>No clients found</h3>
            <p>Add your customers here so you can autofill quotations and invoices in one click.</p>
            {canWrite && (
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                <Plus size={14} /> Add Client
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Client / Company</th>
                  <th>Contact</th>
                  <th className="text-right">Invoices</th>
                  <th className="text-right">Total Billed</th>
                  <th className="text-right">Paid</th>
                  {canWrite && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="tabular">
                {filtered.map((c) => {
                  const st = statsMap.get(c.id) ?? { invoiced: 0, paid: 0, count: 0 }
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="cell-primary">{c.company_name || c.name}</div>
                        <div className="cell-sub">
                          {c.company_name ? c.name : ''}
                          {c.registration_no ? `${c.company_name ? ' • ' : ''}SSM: ${c.registration_no}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>{c.email || '—'}</div>
                        <div className="cell-sub">{c.phone || ''}</div>
                      </td>
                      <td className="text-right">{st.count}</td>
                      <td className="text-right" style={{ fontWeight: 600 }}>{formatMoney(st.invoiced, symbol)}</td>
                      <td className="text-right" style={{ color: '#065F46', fontWeight: 600 }}>
                        {formatMoney(st.paid, symbol)}
                      </td>
                      {canWrite && (
                        <td className="text-right">
                          <div className="row-actions">
                            <button type="button" className="icon-btn" title="Edit client" onClick={() => openEdit(c)}>
                              <Edit2 size={15} />
                            </button>
                            <button type="button" className="icon-btn danger" title="Delete client" onClick={() => void handleDelete(c)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Client' : 'New Client'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="client-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Client'}
            </button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="cli-name">Contact Name *</label>
              <input
                id="cli-name"
                className="input"
                placeholder="e.g. Farah Nadia"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="cli-company">Company Name</label>
              <input
                id="cli-company"
                className="input"
                placeholder="e.g. Awan Digital Sdn Bhd"
                value={form.company_name}
                onChange={(e) => setForm((p) => ({ ...p, company_name: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="cli-email">Email</label>
              <input
                id="cli-email"
                type="email"
                className="input"
                placeholder="accounts@company.my"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="cli-phone">Phone</label>
              <input
                id="cli-phone"
                className="input"
                placeholder="+60 12-345 6789"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="cli-reg">SSM / Business Reg No.</label>
            <input
              id="cli-reg"
              className="input"
              placeholder="Optional"
              value={form.registration_no}
              onChange={(e) => setForm((p) => ({ ...p, registration_no: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="cli-address">Billing Address</label>
            <textarea
              id="cli-address"
              className="textarea"
              placeholder="Street address, city, postcode, state"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            />
          </div>

          <div className="field">
            <label htmlFor="cli-notes">Internal Notes</label>
            <textarea
              id="cli-notes"
              className="textarea"
              placeholder="Optional notes"
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  )
}
