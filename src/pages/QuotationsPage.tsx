import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRightCircle,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { StatusBadge } from '../components/StatusBadge'
import { DocumentFormModal, type DocumentFormValues } from '../components/DocumentForm'
import { DocumentPreviewModal } from '../components/DocumentPreview'
import { supabase } from '../lib/supabase'
import { addDaysIso, calcTotals, formatDate, formatMoney, todayIso } from '../lib/format'
import { downloadQuotationPdf } from '../lib/pdf'
import type { Client, Quotation, QuotationStatus } from '../types/database'

const FILTERS: Array<{ key: 'all' | QuotationStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'sent', label: 'Sent' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'converted', label: 'Converted' },
  { key: 'rejected', label: 'Rejected' },
]

export function QuotationsPage() {
  const { organization, user, canWrite } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [quotations, setQuotations] = useState<Quotation[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | QuotationStatus>('all')

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Quotation | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<Quotation | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [qRes, cRes] = await Promise.all([
      supabase
        .from('quotations')
        .select('*, quotation_items(*)')
        .order('issue_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('name', { ascending: true }),
    ])
    setQuotations((qRes.data as Quotation[]) ?? [])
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
    return quotations.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false
      if (!q) return true
      return [doc.quotation_number, doc.client_name, doc.client_company, doc.client_email].some((v) =>
        v?.toLowerCase().includes(q)
      )
    })
  }, [quotations, search, statusFilter])

  const openCreate = () => {
    setEditing(null)
    setEditorOpen(true)
  }

  const openEdit = (doc: Quotation) => {
    setEditing(doc)
    setEditorOpen(true)
  }

  const handleSave = async (values: DocumentFormValues) => {
    if (!organization?.id) return
    setSubmitting(true)
    try {
      const totals = calcTotals(values.items, values.discount_amount, values.tax_rate)
      const header = {
        organization_id: organization.id,
        client_id: values.client_id,
        status: values.status as QuotationStatus,
        issue_date: values.issue_date,
        valid_until: values.due_or_valid_date || null,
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

      let quotationId = editing?.id
      if (editing) {
        const { error } = await supabase.from('quotations').update(header).eq('id', editing.id)
        if (error) throw error
        await supabase.from('quotation_items').delete().eq('quotation_id', editing.id)
      } else {
        const { data, error } = await supabase
          .from('quotations')
          .insert({ ...header, quotation_number: '', created_by: user?.id ?? null })
          .select()
          .single()
        if (error) throw error
        quotationId = data.id
      }

      const itemRows = values.items.map((item, idx) => ({
        organization_id: organization.id,
        quotation_id: quotationId!,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.line_total,
        sort_order: idx,
      }))
      const { error: itemsErr } = await supabase.from('quotation_items').insert(itemRows)
      if (itemsErr) throw itemsErr

      setEditorOpen(false)
      setEditing(null)
      notify(editing ? 'Quotation updated.' : 'Quotation created.')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleConvert = async (q: Quotation) => {
    const dueDate = addDaysIso(todayIso(), 14)
    const { data, error } = await supabase.rpc('convert_quotation_to_invoice', {
      p_quotation_id: q.id,
      p_due_date: dueDate,
    })
    if (error) {
      notify(error.message, 'error')
      return
    }
    setPreviewDoc(null)
    notify(`Converted ${q.quotation_number} to a new invoice!`)
    await loadData()
    if (data) {
      navigate('/invoices')
    }
  }

  const handleDelete = async (q: Quotation) => {
    if (!window.confirm(`Delete quotation ${q.quotation_number}?`)) return
    const { error } = await supabase.from('quotations').delete().eq('id', q.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify('Quotation deleted.')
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
        due_or_valid_date: editing.valid_until || '',
        discount_amount: Number(editing.discount_amount),
        tax_label: editing.tax_label || 'SST',
        tax_rate: Number(editing.tax_rate),
        notes: editing.notes || '',
        terms: editing.terms || '',
        items: (editing.quotation_items ?? []).slice().sort((a, b) => a.sort_order - b.sort_order),
      }
    : null

  const symbol = organization?.currency_symbol || 'RM'

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Quotations</h1>
          <p className="page-subtitle">Prepare price estimates, export PDFs, and convert accepted quotes into invoices</p>
        </div>
        {canWrite && (
          <button type="button" id="btn-new-quotation" className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> New Quotation
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder="Search quote no., client, company..."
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
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading quotations...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FileSpreadsheet size={22} /></div>
            <h3>No quotations yet</h3>
            <p>Create a quotation to send to your prospect and convert it into an invoice later.</p>
            {canWrite && (
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                <Plus size={14} /> New Quotation
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Quote No.</th>
                  <th>Client</th>
                  <th>Issue Date</th>
                  <th>Valid Until</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {filtered.map((q) => (
                  <tr key={q.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{q.quotation_number}</td>
                    <td>
                      <div className="cell-primary">{q.client_company || q.client_name}</div>
                      {q.client_company && <div className="cell-sub">{q.client_name}</div>}
                    </td>
                    <td>{formatDate(q.issue_date)}</td>
                    <td>{formatDate(q.valid_until)}</td>
                    <td><StatusBadge status={q.status} /></td>
                    <td className="text-right" style={{ fontWeight: 700 }}>{formatMoney(q.total_amount, symbol)}</td>
                    <td className="text-right">
                      <div className="row-actions">
                        <button type="button" className="icon-btn" title="Preview" onClick={() => setPreviewDoc(q)}>
                          <Eye size={15} />
                        </button>
                        {organization && (
                          <button
                            type="button"
                            className="icon-btn accent"
                            title="Download Quotation PDF"
                            onClick={() => downloadQuotationPdf(q, organization)}
                          >
                            <Download size={15} />
                          </button>
                        )}
                        {canWrite && !q.converted_invoice_id && (
                          <button
                            type="button"
                            className="icon-btn accent"
                            title="Convert to Invoice"
                            onClick={() => void handleConvert(q)}
                          >
                            <ArrowRightCircle size={15} />
                          </button>
                        )}
                        {canWrite && (
                          <>
                            <button type="button" className="icon-btn" title="Edit" onClick={() => openEdit(q)}>
                              <Edit2 size={15} />
                            </button>
                            <button type="button" className="icon-btn danger" title="Delete" onClick={() => void handleDelete(q)}>
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {organization && (
        <>
          <DocumentFormModal
            open={editorOpen}
            mode="quotation"
            title={editing ? `Edit Quotation — ${editing.quotation_number}` : 'New Quotation'}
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
            quotation={previewDoc}
            canWrite={canWrite}
            onClose={() => setPreviewDoc(null)}
            onConvertToInvoice={(q) => void handleConvert(q)}
          />
        </>
      )}
    </div>
  )
}
