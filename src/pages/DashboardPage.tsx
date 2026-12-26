import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  ReceiptText,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { StatusBadge } from '../components/StatusBadge'
import { supabase } from '../lib/supabase'
import { seedDemoWorkspaceData } from '../lib/demoData'
import { formatDate, formatMoney, getDisplayInvoiceStatus } from '../lib/format'
import { downloadInvoicePdf, downloadReceiptPdf } from '../lib/pdf'
import type { Invoice, Payment, Quotation } from '../types/database'

export function DashboardPage() {
  const { organization, profile, user, canWrite, refreshProfile } = useAuth()
  const { notify } = useToast()

  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [quotations, setQuotations] = useState<Quotation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    const [invRes, qtRes, payRes] = await Promise.all([
      supabase
        .from('invoices')
        .select('*, invoice_items(*)')
        .order('issue_date', { ascending: false })
        .limit(100),
      supabase.from('quotations').select('*').order('issue_date', { ascending: false }).limit(50),
      supabase
        .from('payments')
        .select('*, invoices(invoice_number, client_name, client_company, client_email, total_amount, paid_amount)')
        .order('payment_date', { ascending: false })
        .limit(100),
    ])

    setInvoices((invRes.data as Invoice[]) ?? [])
    setQuotations((qtRes.data as Quotation[]) ?? [])
    setPayments((payRes.data as Payment[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const symbol = organization?.currency_symbol || 'RM'

  const stats = useMemo(() => {
    const activeInvoices = invoices.filter((i) => i.status !== 'cancelled')
    const totalInvoiced = activeInvoices.reduce((s, i) => s + Number(i.total_amount), 0)
    const totalCollected = payments.reduce((s, p) => s + Number(p.amount), 0)
    const outstanding = activeInvoices.reduce(
      (s, i) => s + Math.max(Number(i.total_amount) - Number(i.paid_amount), 0),
      0
    )
    const overdueCount = activeInvoices.filter((i) => getDisplayInvoiceStatus(i) === 'overdue').length
    const pendingQuotes = quotations.filter((q) => q.status === 'draft' || q.status === 'sent').length
    const pendingQuoteValue = quotations
      .filter((q) => q.status === 'draft' || q.status === 'sent')
      .reduce((s, q) => s + Number(q.total_amount), 0)

    return {
      totalInvoiced,
      totalCollected,
      outstanding,
      overdueCount,
      pendingQuotes,
      pendingQuoteValue,
      invoiceCount: activeInvoices.length,
      receiptCount: payments.length,
    }
  }, [invoices, payments, quotations])

  const monthlySeries = useMemo(() => {
    const now = new Date()
    const months: Array<{ key: string; label: string; invoiced: number; collected: number }> = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleDateString('en-MY', { month: 'short' })
      months.push({ key, label, invoiced: 0, collected: 0 })
    }
    const map = new Map(months.map((m) => [m.key, m]))
    invoices.forEach((inv) => {
      if (inv.status === 'cancelled') return
      const key = inv.issue_date?.slice(0, 7)
      const bucket = map.get(key)
      if (bucket) bucket.invoiced += Number(inv.total_amount)
    })
    payments.forEach((pay) => {
      const key = pay.payment_date?.slice(0, 7)
      const bucket = map.get(key)
      if (bucket) bucket.collected += Number(pay.amount)
    })
    return months
  }, [invoices, payments])

  const handleLoadSample = async () => {
    if (!organization?.id || !user?.id) return
    setSeeding(true)
    try {
      await seedDemoWorkspaceData(organization.id, user.id)
      await refreshProfile()
      await loadDashboard()
      notify('Sample clients, quotation, invoices, and receipts added.')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample data.', 'error')
    } finally {
      setSeeding(false)
    }
  }

  const isEmpty = !loading && invoices.length === 0 && quotations.length === 0 && payments.length === 0

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Hello, {profile?.full_name?.split(' ')[0] || 'there'}</h1>
          <p className="page-subtitle">
            Financial snapshot for <strong>{organization?.name || 'your business'}</strong>
          </p>
        </div>
        {canWrite && (
          <div className="header-actions">
            <Link to="/quotations?new=1" className="btn btn-secondary">
              <FileSpreadsheet size={16} /> New Quotation
            </Link>
            <Link to="/invoices?new=1" className="btn btn-primary">
              <Plus size={16} /> New Invoice
            </Link>
          </div>
        )}
      </div>

      {isEmpty && canWrite && (
        <div
          className="card card-padded"
          style={{
            marginBottom: 20,
            background: 'linear-gradient(120deg, #0D2622 0%, #143D36 100%)',
            color: '#FFFFFF',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 18,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#6EE7B7', fontWeight: 600 }}>
              <Sparkles size={14} /> Ready to explore
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 700, marginTop: 4 }}>
              Your workspace is clean and ready
            </h2>
            <p style={{ color: '#B7CFC9', fontSize: 13.5, marginTop: 4, maxWidth: 520 }}>
              Start by creating your first quotation or invoice, or populate realistic Malaysian sample
              records so you can test PDF downloads, receipt tracking, and reports immediately.
            </p>
          </div>
          <button
            type="button"
            className="btn"
            style={{ background: '#10B981', color: '#06211B' }}
            onClick={() => void handleLoadSample()}
            disabled={seeding}
          >
            <Sparkles size={15} /> {seeding ? 'Loading...' : 'Load Sample Data'}
          </button>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Total Collected</span>
            <Wallet size={16} color="#059669" />
          </div>
          <div className="kpi-value emerald">{formatMoney(stats.totalCollected, symbol)}</div>
          <div className="kpi-foot">{stats.receiptCount} payment receipt{stats.receiptCount === 1 ? '' : 's'}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Total Invoiced</span>
            <TrendingUp size={16} color="#0D6B5F" />
          </div>
          <div className="kpi-value">{formatMoney(stats.totalInvoiced, symbol)}</div>
          <div className="kpi-foot">{stats.invoiceCount} active invoice{stats.invoiceCount === 1 ? '' : 's'}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Outstanding Balance</span>
            <Clock size={16} color="#D97706" />
          </div>
          <div className={`kpi-value ${stats.outstanding > 0 ? 'warn' : ''}`}>
            {formatMoney(stats.outstanding, symbol)}
          </div>
          <div className="kpi-foot">
            {stats.overdueCount > 0
              ? `${stats.overdueCount} overdue invoice${stats.overdueCount === 1 ? '' : 's'}`
              : 'No overdue invoices'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Open Quotations</span>
            <FileSpreadsheet size={16} color="#2563EB" />
          </div>
          <div className="kpi-value">{formatMoney(stats.pendingQuoteValue, symbol)}</div>
          <div className="kpi-foot">{stats.pendingQuotes} awaiting conversion</div>
        </div>
      </div>

      <div className="grid-asymmetric" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Revenue Trend (Last 6 Months)</div>
              <div className="card-desc">Comparison of billed invoices vs collected receipts</div>
            </div>
            <Link to="/reports" className="btn btn-ghost btn-sm">
              Full Report <ArrowUpRight size={14} />
            </Link>
          </div>
          <div style={{ padding: '18px 18px 12px', height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF2" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                />
                <Tooltip
                  formatter={(value) => formatMoney(Number(value), symbol)}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E3E8EE',
                    boxShadow: '0 8px 20px rgba(15,23,42,0.08)',
                    fontSize: 12.5,
                  }}
                />
                <Bar dataKey="invoiced" name="Invoiced" fill="#CBD5E1" radius={[5, 5, 0, 0]} maxBarSize={32} />
                <Bar dataKey="collected" name="Collected" fill="#0D6B5F" radius={[5, 5, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Recent Receipts</div>
              <div className="card-desc">Latest recorded customer payments</div>
            </div>
            <Link to="/receipts" className="btn btn-ghost btn-sm">
              View All <ArrowUpRight size={14} />
            </Link>
          </div>
          {payments.length === 0 ? (
            <div className="empty-state" style={{ padding: '42px 18px' }}>
              <div className="empty-icon"><ReceiptText size={22} /></div>
              <h3>No receipts yet</h3>
              <p>Payments recorded against invoices automatically issue downloadable receipts.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <tbody>
                  {payments.slice(0, 5).map((pay) => (
                    <tr key={pay.id}>
                      <td>
                        <div className="cell-primary mono">{pay.receipt_number}</div>
                        <div className="cell-sub">
                          {pay.invoices?.client_company || pay.invoices?.client_name || 'Customer'} • {pay.payment_method}
                        </div>
                      </td>
                      <td className="text-right tabular">
                        <div style={{ fontWeight: 700, color: '#065F46' }}>
                          {formatMoney(pay.amount, symbol)}
                        </div>
                        <div className="cell-sub">{formatDate(pay.payment_date)}</div>
                      </td>
                      <td style={{ width: 44, textAlign: 'right' }}>
                        {organization && (
                          <button
                            type="button"
                            className="icon-btn accent"
                            title="Download Receipt PDF"
                            onClick={() => downloadReceiptPdf(pay, organization)}
                          >
                            <Download size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Recent Invoices</div>
            <div className="card-desc">Track payment status and download invoice PDFs</div>
          </div>
          <Link to="/invoices" className="btn btn-ghost btn-sm">
            Manage Invoices <ArrowUpRight size={14} />
          </Link>
        </div>
        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading...</div>
        ) : invoices.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><FileText size={22} /></div>
            <h3>No invoices created yet</h3>
            <p>Create your first invoice or convert an accepted quotation.</p>
            {canWrite && (
              <Link to="/invoices?new=1" className="btn btn-primary btn-sm">
                <Plus size={14} /> Create First Invoice
              </Link>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Balance</th>
                  <th className="text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {invoices.slice(0, 6).map((inv) => {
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
                      <td className="text-right" style={{ color: bal > 0 ? '#92400E' : '#065F46', fontWeight: 600 }}>
                        {formatMoney(bal, symbol)}
                      </td>
                      <td className="text-right">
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
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
