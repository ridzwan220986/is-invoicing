import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Plus, ReceiptText, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { PaymentModal, type PaymentFormValues } from '../components/PaymentModal'
import { supabase } from '../lib/supabase'
import { formatDate, formatMoney } from '../lib/format'
import { downloadReceiptPdf } from '../lib/pdf'
import type { Invoice, Payment } from '../types/database'

export function ReceiptsPage() {
  const { organization, user, canWrite } = useAuth()
  const { notify } = useToast()

  const [payments, setPayments] = useState<Payment[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [methodFilter, setMethodFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [pRes, iRes] = await Promise.all([
      supabase
        .from('payments')
        .select('*, invoices(invoice_number, client_name, client_company, client_email, total_amount, paid_amount)')
        .order('payment_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('invoices').select('*').order('issue_date', { ascending: false }),
    ])
    setPayments((pRes.data as Payment[]) ?? [])
    setInvoices((iRes.data as Invoice[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return payments.filter((p) => {
      if (methodFilter !== 'all' && p.payment_method !== methodFilter) return false
      if (!q) return true
      return [
        p.receipt_number,
        p.reference_no,
        p.payment_method,
        p.invoices?.invoice_number,
        p.invoices?.client_name,
        p.invoices?.client_company,
      ].some((v) => v?.toLowerCase().includes(q))
    })
  }, [payments, search, methodFilter])

  const totalCollected = useMemo(
    () => filtered.reduce((sum, p) => sum + Number(p.amount), 0),
    [filtered]
  )

  const handleRecordPayment = async (values: PaymentFormValues) => {
    if (!organization?.id) return
    setSubmitting(true)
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
      setModalOpen(false)
      notify(`Receipt ${data.receipt_number} recorded.`)
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (p: Payment) => {
    if (
      !window.confirm(
        `Void receipt ${p.receipt_number}? The linked invoice balance will be recalculated automatically.`
      )
    ) {
      return
    }
    const { error } = await supabase.from('payments').delete().eq('id', p.id)
    if (error) {
      notify(error.message, 'error')
      return
    }
    notify('Receipt removed and invoice balance updated.')
    await loadData()
  }

  const symbol = organization?.currency_symbol || 'RM'

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Payment Receipts</h1>
          <p className="page-subtitle">
            Complete ledger of collected payments — total showing:{' '}
            <strong className="tabular" style={{ color: '#065F46' }}>{formatMoney(totalCollected, symbol)}</strong>
          </p>
        </div>
        {canWrite && (
          <button type="button" id="btn-record-payment" className="btn btn-primary" onClick={() => setModalOpen(true)}>
            <Plus size={16} /> Record Payment
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              placeholder="Search receipt no., invoice, client, ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 190 }}
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
          >
            <option value="all">All Payment Methods</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="DuitNow">DuitNow</option>
            <option value="Online Banking">Online Banking</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="Cheque">Cheque</option>
            <option value="Other">Other</option>
          </select>
        </div>

        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading receipts...</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><ReceiptText size={22} /></div>
            <h3>No payment receipts recorded</h3>
            <p>Record a payment against an unpaid or partial invoice to issue an official PDF receipt.</p>
            {canWrite && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
                <Plus size={14} /> Record Payment
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Receipt No.</th>
                  <th>Date</th>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{p.receipt_number}</td>
                    <td>{formatDate(p.payment_date)}</td>
                    <td className="mono">{p.invoices?.invoice_number || '—'}</td>
                    <td>
                      <div className="cell-primary">{p.invoices?.client_company || p.invoices?.client_name || '—'}</div>
                      {p.invoices?.client_company && <div className="cell-sub">{p.invoices.client_name}</div>}
                    </td>
                    <td><span className="role-chip">{p.payment_method}</span></td>
                    <td className="mono" style={{ color: 'var(--ink-muted)' }}>{p.reference_no || '—'}</td>
                    <td className="text-right" style={{ fontWeight: 700, color: '#065F46' }}>
                      {formatMoney(p.amount, symbol)}
                    </td>
                    <td className="text-right">
                      <div className="row-actions">
                        {organization && (
                          <button
                            type="button"
                            className="icon-btn accent"
                            title="Download Receipt PDF"
                            onClick={() => downloadReceiptPdf(p, organization)}
                          >
                            <Download size={15} />
                          </button>
                        )}
                        {canWrite && (
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Void / Delete Receipt"
                            onClick={() => void handleDelete(p)}
                          >
                            <Trash2 size={15} />
                          </button>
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
        <PaymentModal
          open={modalOpen}
          invoices={invoices}
          currencySymbol={symbol}
          submitting={submitting}
          onClose={() => setModalOpen(false)}
          onSubmit={handleRecordPayment}
        />
      )}
    </div>
  )
}
