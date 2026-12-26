import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Modal } from './Modal'
import { addDaysIso, calcTotals, formatMoney, round2, todayIso } from '../lib/format'
import type { Client, InvoiceStatus, LineItem, Organization, QuotationStatus } from '../types/database'

export interface DocumentFormValues {
  client_id: string | null
  client_name: string
  client_company: string
  client_email: string
  client_phone: string
  client_address: string
  status: InvoiceStatus | QuotationStatus
  issue_date: string
  due_or_valid_date: string
  discount_amount: number
  tax_label: string
  tax_rate: number
  notes: string
  terms: string
  items: LineItem[]
}

interface DocumentFormModalProps {
  open: boolean
  mode: 'invoice' | 'quotation'
  title: string
  organization: Organization
  clients: Client[]
  initialValues?: DocumentFormValues | null
  submitting: boolean
  onClose: () => void
  onSubmit: (values: DocumentFormValues) => Promise<void>
}

const INVOICE_STATUS_OPTIONS: InvoiceStatus[] = ['draft', 'unpaid', 'overdue', 'cancelled']
const QUOTATION_STATUS_OPTIONS: QuotationStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'expired']

function blankItem(sortOrder: number): LineItem {
  return { description: '', quantity: 1, unit_price: 0, line_total: 0, sort_order: sortOrder }
}

export function DocumentFormModal({
  open,
  mode,
  title,
  organization,
  clients,
  initialValues,
  submitting,
  onClose,
  onSubmit,
}: DocumentFormModalProps) {
  const defaultIssue = todayIso()
  const [form, setForm] = useState<DocumentFormValues>({
    client_id: null,
    client_name: '',
    client_company: '',
    client_email: '',
    client_phone: '',
    client_address: '',
    status: mode === 'invoice' ? 'unpaid' : 'draft',
    issue_date: defaultIssue,
    due_or_valid_date: addDaysIso(defaultIssue, mode === 'invoice' ? 14 : 30),
    discount_amount: 0,
    tax_label: organization.default_tax_label || 'SST',
    tax_rate: Number(organization.default_tax_rate ?? 0),
    notes: '',
    terms: organization.payment_terms || '',
    items: [blankItem(0)],
  })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (initialValues) {
      setForm({
        ...initialValues,
        items: initialValues.items.length > 0 ? initialValues.items : [blankItem(0)],
      })
    } else {
      const issue = todayIso()
      setForm({
        client_id: null,
        client_name: '',
        client_company: '',
        client_email: '',
        client_phone: '',
        client_address: '',
        status: mode === 'invoice' ? 'unpaid' : 'draft',
        issue_date: issue,
        due_or_valid_date: addDaysIso(issue, mode === 'invoice' ? 14 : 30),
        discount_amount: 0,
        tax_label: organization.default_tax_label || 'SST',
        tax_rate: Number(organization.default_tax_rate ?? 0),
        notes: '',
        terms: organization.payment_terms || '',
        items: [blankItem(0)],
      })
    }
  }, [open, initialValues, mode, organization])

  const totals = useMemo(
    () => calcTotals(form.items, form.discount_amount, form.tax_rate),
    [form.items, form.discount_amount, form.tax_rate]
  )

  const handleSelectClient = (clientId: string) => {
    if (!clientId) {
      setForm((prev) => ({ ...prev, client_id: null }))
      return
    }
    const found = clients.find((c) => c.id === clientId)
    if (!found) return
    setForm((prev) => ({
      ...prev,
      client_id: found.id,
      client_name: found.name,
      client_company: found.company_name || '',
      client_email: found.email || '',
      client_phone: found.phone || '',
      client_address: found.address || '',
    }))
  }

  const updateItem = (idx: number, patch: Partial<LineItem>) => {
    setForm((prev) => {
      const next = prev.items.map((item, i) => {
        if (i !== idx) return item
        const merged = { ...item, ...patch }
        merged.line_total = round2((Number(merged.quantity) || 0) * (Number(merged.unit_price) || 0))
        return merged
      })
      return { ...prev, items: next }
    })
  }

  const addItem = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, blankItem(prev.items.length)] }))
  }

  const removeItem = (idx: number) => {
    setForm((prev) => {
      const next = prev.items.filter((_, i) => i !== idx).map((item, i) => ({ ...item, sort_order: i }))
      return { ...prev, items: next.length ? next : [blankItem(0)] }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!form.client_name.trim()) {
      setError('Please enter a client contact name.')
      return
    }
    const validItems = form.items.filter((i) => i.description.trim() !== '')
    if (validItems.length === 0) {
      setError('Add at least one line item with a description.')
      return
    }
    if (validItems.some((i) => Number(i.quantity) <= 0)) {
      setError('Line item quantities must be greater than 0.')
      return
    }

    try {
      await onSubmit({
        ...form,
        client_name: form.client_name.trim(),
        items: validItems.map((i, idx) => ({
          ...i,
          description: i.description.trim(),
          quantity: Number(i.quantity),
          unit_price: Number(i.unit_price),
          line_total: round2(Number(i.quantity) * Number(i.unit_price)),
          sort_order: idx,
        })),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save document.')
    }
  }

  const symbol = organization.currency_symbol || 'RM'
  const statusOptions = mode === 'invoice' ? INVOICE_STATUS_OPTIONS : QUOTATION_STATUS_OPTIONS

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="wide"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form="document-editor-form" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'invoice' ? 'Save Invoice' : 'Save Quotation'}
          </button>
        </>
      }
    >
      <form id="document-editor-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {error && <div className="alert-box alert-error">{error}</div>}

        <div className="form-grid-3">
          <div className="field">
            <label htmlFor="doc-client-select">Select Saved Client</label>
            <select
              id="doc-client-select"
              className="select"
              value={form.client_id ?? ''}
              onChange={(e) => handleSelectClient(e.target.value)}
            >
              <option value="">Manual entry / Custom client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name ? `${c.company_name} (${c.name})` : c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="doc-issue-date">Issue Date</label>
            <input
              id="doc-issue-date"
              type="date"
              className="input"
              value={form.issue_date}
              onChange={(e) => setForm((p) => ({ ...p, issue_date: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="doc-due-date">{mode === 'invoice' ? 'Due Date' : 'Valid Until'}</label>
            <input
              id="doc-due-date"
              type="date"
              className="input"
              value={form.due_or_valid_date}
              onChange={(e) => setForm((p) => ({ ...p, due_or_valid_date: e.target.value }))}
            />
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label htmlFor="doc-client-name">Client Contact Name *</label>
            <input
              id="doc-client-name"
              className="input"
              placeholder="e.g. Farah Nadia"
              value={form.client_name}
              onChange={(e) => setForm((p) => ({ ...p, client_name: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="doc-client-company">Company Name</label>
            <input
              id="doc-client-company"
              className="input"
              placeholder="e.g. Awan Digital Sdn Bhd"
              value={form.client_company}
              onChange={(e) => setForm((p) => ({ ...p, client_company: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="doc-status">Status</label>
            <select
              id="doc-status"
              className="select"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as InvoiceStatus | QuotationStatus }))}
            >
              {statusOptions.map((st) => (
                <option key={st} value={st}>
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </option>
              ))}
              {(form.status === 'paid' || form.status === 'partial' || form.status === 'converted') && (
                <option value={form.status}>{form.status.charAt(0).toUpperCase() + form.status.slice(1)}</option>
              )}
            </select>
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field">
            <label htmlFor="doc-client-email">Client Email</label>
            <input
              id="doc-client-email"
              type="email"
              className="input"
              placeholder="billing@company.my"
              value={form.client_email}
              onChange={(e) => setForm((p) => ({ ...p, client_email: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="doc-client-phone">Client Phone</label>
            <input
              id="doc-client-phone"
              className="input"
              placeholder="+60 12-345 6789"
              value={form.client_phone}
              onChange={(e) => setForm((p) => ({ ...p, client_phone: e.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="doc-client-address">Client Address</label>
            <input
              id="doc-client-address"
              className="input"
              placeholder="Kuala Lumpur, Malaysia"
              value={form.client_address}
              onChange={(e) => setForm((p) => ({ ...p, client_address: e.target.value }))}
            />
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-secondary)' }}>Line Items *</label>
            <button type="button" className="btn btn-soft btn-sm" onClick={addItem}>
              <Plus size={14} /> Add Item
            </button>
          </div>
          <div className="line-items-wrap">
            <table className="line-items-table">
              <thead>
                <tr>
                  <th style={{ width: '48%' }}>Description</th>
                  <th style={{ width: '14%' }}>Qty</th>
                  <th style={{ width: '18%' }}>Unit Price ({symbol})</th>
                  <th style={{ width: '14%', textAlign: 'right' }}>Total</th>
                  <th style={{ width: '6%' }} />
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <input
                        className="input"
                        placeholder="Service or product description"
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        className="input tabular"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input tabular"
                        value={item.unit_price}
                        onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                      />
                    </td>
                    <td className="text-right tabular" style={{ fontWeight: 600, paddingRight: 10 }}>
                      {formatMoney((Number(item.quantity) || 0) * (Number(item.unit_price) || 0), symbol)}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => removeItem(idx)}
                        aria-label="Remove item"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 260, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="doc-discount">Discount ({symbol})</label>
                <input
                  id="doc-discount"
                  type="number"
                  step="0.01"
                  min="0"
                  className="input tabular"
                  value={form.discount_amount}
                  onChange={(e) => setForm((p) => ({ ...p, discount_amount: Number(e.target.value) }))}
                />
              </div>
              <div className="field">
                <label htmlFor="doc-tax-label">Tax Label</label>
                <input
                  id="doc-tax-label"
                  className="input"
                  value={form.tax_label}
                  onChange={(e) => setForm((p) => ({ ...p, tax_label: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="doc-tax-rate">Tax Rate (%)</label>
                <input
                  id="doc-tax-rate"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  className="input tabular"
                  value={form.tax_rate}
                  onChange={(e) => setForm((p) => ({ ...p, tax_rate: Number(e.target.value) }))}
                />
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="doc-notes">Notes</label>
                <textarea
                  id="doc-notes"
                  className="textarea"
                  placeholder="Optional message for the client..."
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="doc-terms">Terms &amp; Conditions</label>
                <textarea
                  id="doc-terms"
                  className="textarea"
                  placeholder="Payment terms, validity, etc."
                  value={form.terms}
                  onChange={(e) => setForm((p) => ({ ...p, terms: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="totals-panel tabular">
            <div className="totals-row">
              <span>Subtotal</span>
              <span>{formatMoney(totals.subtotal, symbol)}</span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="totals-row" style={{ color: 'var(--danger-fg)' }}>
                <span>Discount</span>
                <span>- {formatMoney(totals.discountAmount, symbol)}</span>
              </div>
            )}
            <div className="totals-row">
              <span>
                {form.tax_label || 'Tax'} ({form.tax_rate || 0}%)
              </span>
              <span>{formatMoney(totals.taxAmount, symbol)}</span>
            </div>
            <div className="totals-row grand">
              <span>Total</span>
              <span>{formatMoney(totals.totalAmount, symbol)}</span>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  )
}
