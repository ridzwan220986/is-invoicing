import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  CreditCard,
  Download,
  Edit2,
  Eye,
  FileText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { StatusBadge } from '../components/StatusBadge'
import { DocumentFormModal, type DocumentFormValues } from '../components/DocumentForm'
import { DocumentPreviewModal } from '../components/DocumentPreview'
import { PaymentModal, type PaymentFormValues } from '../components/PaymentModal'
import { supabase } from '../lib/supabase'
import { calcTotals, formatDate, formatMoney, getDisplayInvoiceStatus } from '../lib/format'
import { downloadInvoicePdf } from '../lib/pdf'
import type { Client, Invoice, InvoiceStatus } from '../types/database'

const FILTERS: Array<{ key: 'all' | InvoiceStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'partial', label: 'Partial' },
  { key: 'paid', label: 'Paid' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'draft', label: 'Draft' },
]

export function InvoicesPage() {
  const { organization, user, canWrite } = useAuth()
  const { notify } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all')

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<Invoice | null>(null)

  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paying, setPaying] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [iRes, cRes] = await Promise.all([
      supabase
        .from('invoices')
        .select('*, invoice_items(*)')
        .order('issue_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('name', { ascending: true }),
    ])
    setInvoices((iRes.data as Invoice[]) ?? [])
    setClients((cRes.data as Client[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (searchParams.get('new') === '1' && canWrite) {
      setEditing(null)
      setEditorOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, canWrite])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter((inv) => {
      const displaySt = getDisplayInvoiceStatus(inv)
      if (statusFilter !== 'all' && displaySt !== statusFilter) return false
      if (!q) return true
      return [inv.invoice_number, inv.client_name, inv.client_company, inv.client_email].some((v) =>
        v?.toLowerCase().includes(q)
      )
    })
  }, [invoices, search, statusFilter])

  const openCreate = () => {
    setEditing(null)
    setEditorOpen(true)
  }

  const openEdit = (inv: Invoice) => {
    setEditing(inv)
    setEditorOpen(true)
  }

  const openPayment = (inv: Invoice) => {
    setPreviewDoc(null)
    setPaymentTarget(inv)
    setPaymentOpen(true)
  }

  const handleSave = async (values: DocumentFormValues) => {
    if (!organization?.id) return
    setSubmitting(true)
    try {
      const totals = calcTotals(values.items, values.discount_amount, values.tax_rate)
      const header = {
        organization_id: organization.id,
        client_id: values.client_id,
        status: values.status as InvoiceStatus,
        issue_date: values.issue_date,
        due_date: values.due_or_valid_date || null,
        client_name: values.client_name,
        client_company: values.client_company.trim() || null,
        client_email: values.client_email.trim() || null,
        client_phone: values.client_phone.trim() || null,
        client_address: values.client_address.trim() || null,
        subtotal: totals.subtotal,
        discount_amount: totals.discountAmount,
        tax_label: values.tax_label.trim() || 'SST',
        tax_rate: values.tax_rate,
        tax_amount: totals.taxAmount,
        total_amount: totals.totalAmount,
        notes: values.notes.trim() || null,
        terms: values.terms.trim() || null,
      }

      let invoiceId = editing?.id
      if (editing) {
        const { error } = await supabase.from('invoices').update(header).eq('id', editing.id)
        if (error) throw error
        await supabase.from('invoice_items').delete().eq('invoice_id', editing.id)
      } else {
        const { data, error } = await supabase
          .from('invoices')
          .insert({ ...header, invoice_number: '', paid_amount: 0, created_by: user?.id ?? null })
          .select()
          .single()
        if (error) throw error
        invoiceId = data.id
      }

      const itemRows = values.items.map((item, idx) => ({
        organization_id: organization.id,
        invoice_id: invoiceId!,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.line_total,
        sort_order: idx,
      }))
      const { error: itemsErr } = await supabase.from('invoice_items').insert(itemRows)
      if (itemsErr) throw itemsErr

      setEditorOpen(false)
      setEditing(null)
      notify(editing ? 'Invoice updated.' : 'Invoice created.')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleRecordPayment = async (values: PaymentFormValues) => {
    if (!organization?.id) return
    setPaying(true)
    try {
      const { data, error } = await supabase
        .from('payments')
        .insert({
          organization_id: organization.id,
          invoice_id: values.invoice_id,
          receipt_number: '',
          payment_date: values.payment_date,
          amount: values.amount,
          payment_method: values.payment_method,
          reference_no: values.reference_no || null,
          notes: values.notes || null,
          received_by: user?.id ?? null,
        })
        .select()
        .single()
      if (error) throw error
      setPaymentOpen(false)
      setPaymentTarget(null)
      notify(`Payment recorded — Receipt ${data.receipt_number} issued.`)
      await loadData()
    } finally {
      setPaying(false)
    }
  }

  const handleDelete = async (inv: Invoice) => {
    if (!window.confirm(`Delete invoice ${inv.invoice_number} and its associated payment receipts?`)) return
    const { error } = await supabase.from('invoices').delete().eq('id', inv.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify('Invoice deleted.')
    await loadData()
  }

  const initialValues: DocumentFormValues | null = editing
    ? {
        client_id: editing.client_id,
        client_name: editing.client_name,
        client_company: editing.client_company || '',
        client_email: editing.client_email || '',
        client_phone: editing.client_phone || '',
        client_address: editing.client_address || '',
        status: editing.status,
        issue_date: editing.issue_date,
        due_or_valid_date: editing.due_date || '',
        discount_amount: Number(editing.discount_amount),
        tax_label: editing.tax_label || 'SST',
        tax_rate: Number(editing.tax_rate),
        notes: editing.notes || '',
        terms: editing.terms || '',
        items: (editing.invoice_items ?? []).slice().sort((a, b) => a.sort_order - b.sort_order),
      }
    : null

  const symbol = organization?.currency_symbol || 'RM'

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Invoices</h1>
          <p className="page-subtitle">Issue invoices, download A4 PDF copies, and record partial or full payments</p>
        </div>
        {canWrite && (
          <button type="button" id="btn-new-invoice" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> New Invoice
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder="Search invoice no., client, company..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="filter-pills">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`filter-pill ${statusFilter === f.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading invoices...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FileText size={22} /></div>
            <h3>No invoices found</h3>
            <p>Create a new invoice or convert a quotation to start tracking payments.</p>
            {canWrite && (
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                <Plus size={14} /> New Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice No.</th>
                  <th>Client</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Balance</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {filtered.map((inv) => {
                  const st = getDisplayInvoiceStatus(inv)
                  const bal = Math.max(Number(inv.total_amount) - Number(inv.paid_amount), 0)
                  return (
                    <tr key={inv.id}>
                      <td className="mono" style={{ fontWeight: 600 }}>{inv.invoice_number}</td>
                      <td>
                        <div className="cell-primary">{inv.client_company || inv.client_name}</div>
                        {inv.client_company && <div className="cell-sub">{inv.client_name}</div>}
                      </td>
                      <td>{formatDate(inv.issue_date)}</td>
                      <td>{formatDate(inv.due_date)}</td>
                      <td><StatusBadge status={st} /></td>
                      <td className="text-right" style={{ fontWeight: 600 }}>{formatMoney(inv.total_amount, symbol)}</td>
                      <td className="text-right" style={{ color: '#065F46' }}>{formatMoney(inv.paid_amount, symbol)}</td>
                      <td className="text-right" style={{ fontWeight: 700, color: bal > 0 ? '#92400E' : '#065F46' }}>
                        {formatMoney(bal, symbol)}
                      </td>
                      <td className="text-right">
                        <div className="row-actions">
                          <button type="button" className="icon-btn" title="Preview" onClick={() => setPreviewDoc(inv)}>
                            <Eye size={15} />
                          </button>
                          {organization && (
                            <button
                              type="button"
                              className="icon-btn accent"
                              title="Download Invoice PDF"
                              onClick={() => downloadInvoicePdf(inv, organization)}
                            >
                              <Download size={15} />
                            </button>
                          )}
                          {canWrite && bal > 0.009 && st !== 'cancelled' && (
                            <button
                              type="button"
                              className="icon-btn accent"
                              title="Record Payment"
                              onClick={() => openPayment(inv)}
                            >
                              <CreditCard size={15} />
                            </button>
                          )}
                          {canWrite && (
                            <>
                              <button type="button" className="icon-btn" title="Edit" onClick={() => openEdit(inv)}>
                                <Edit2 size={15} />
                              </button>
                              <button type="button" className="icon-btn danger" title="Delete" onClick={() => void handleDelete(inv)}>
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {organization && (
        <>
          <DocumentFormModal
            open={editorOpen}
            mode="invoice"
            title={editing ? `Edit Invoice — ${editing.invoice_number}` : 'New Invoice'}
            organization={organization}
            clients={clients}
            initialValues={initialValues}
            submitting={submitting}
            onClose={() => setEditorOpen(false)}
            onSubmit={handleSave}
          />
          <DocumentPreviewModal
            open={Boolean(previewDoc)}
            organization={organization}
            invoice={previewDoc}
            canWrite={canWrite}
            onClose={() => setPreviewDoc(null)}
            onRecordPayment={openPayment}
          />
          <PaymentModal
            open={paymentOpen}
            invoices={invoices}
            preselectedInvoice={paymentTarget}
            currencySymbol={symbol}
            submitting={paying}
            onClose={() => {
              setPaymentOpen(false)
              setPaymentTarget(null)
            }}
            onSubmit={handleRecordPayment}
          />
        </>
      )}
    </div>
  )
}
