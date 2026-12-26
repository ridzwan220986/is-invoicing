import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, FileDown } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { exportCsv, formatMoney, getDisplayInvoiceStatus } from '../lib/format'
import { downloadReportPdf } from '../lib/pdf'
import type { Invoice, Payment } from '../types/database'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function ReportsPage() {
  const { organization } = useAuth()
  const currentYear = String(new Date().getFullYear())
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [iRes, pRes] = await Promise.all([
      supabase.from('invoices').select('*').order('issue_date', { ascending: false }),
      supabase.from('payments').select('*').order('payment_date', { ascending: false }),
    ])
    setInvoices((iRes.data as Invoice[]) ?? [])
    setPayments((pRes.data as Payment[]) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const years = useMemo(() => {
    const set = new Set<string>([currentYear])
    invoices.forEach((i) => {
      if (i.issue_date) set.add(i.issue_date.slice(0, 4))
    })
    payments.forEach((p) => {
      if (p.payment_date) set.add(p.payment_date.slice(0, 4))
    })
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [invoices, payments, currentYear])

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.status !== 'cancelled' && (selectedYear === 'all' || i.issue_date?.startsWith(selectedYear))
      ),
    [invoices, selectedYear]
  )

  const filteredPayments = useMemo(
    () => payments.filter((p) => selectedYear === 'all' || p.payment_date?.startsWith(selectedYear)),
    [payments, selectedYear]
  )

  const summary = useMemo(() => {
    const totalInvoiced = filteredInvoices.reduce((s, i) => s + Number(i.total_amount), 0)
    const totalCollected = filteredPayments.reduce((s, p) => s + Number(p.amount), 0)
    const totalOutstanding = filteredInvoices.reduce(
      (s, i) => s + Math.max(Number(i.total_amount) - Number(i.paid_amount), 0),
      0
    )
    const paidCount = filteredInvoices.filter((i) => getDisplayInvoiceStatus(i) === 'paid').length
    const overdueCount = filteredInvoices.filter((i) => getDisplayInvoiceStatus(i) === 'overdue').length
    const collectionRate = totalInvoiced > 0 ? Math.min(Math.round((totalCollected / totalInvoiced) * 100), 100) : 0

    // Monthly series
    const monthly = MONTHS.map((label, idx) => ({
      month: label,
      monthKey: String(idx + 1).padStart(2, '0'),
      invoiced: 0,
      collected: 0,
    }))
    filteredInvoices.forEach((i) => {
      const m = Number(i.issue_date?.slice(5, 7))
      if (m >= 1 && m <= 12) monthly[m - 1].invoiced += Number(i.total_amount)
    })
    filteredPayments.forEach((p) => {
      const m = Number(p.payment_date?.slice(5, 7))
      if (m >= 1 && m <= 12) monthly[m - 1].collected += Number(p.amount)
    })

    // Payment methods
    const methodMap = new Map<string, { method: string; total: number; count: number }>()
    filteredPayments.forEach((p) => {
      const curr = methodMap.get(p.payment_method) ?? { method: p.payment_method, total: 0, count: 0 }
      curr.total += Number(p.amount)
      curr.count += 1
      methodMap.set(p.payment_method, curr)
    })
    const methodBreakdown = Array.from(methodMap.values()).sort((a, b) => b.total - a.total)

    // Client summary
    const clientMap = new Map<string, { client: string; invoiced: number; paid: number; outstanding: number }>()
    filteredInvoices.forEach((inv) => {
      const key = inv.client_company || inv.client_name
      const curr = clientMap.get(key) ?? { client: key, invoiced: 0, paid: 0, outstanding: 0 }
      curr.invoiced += Number(inv.total_amount)
      curr.paid += Number(inv.paid_amount)
      curr.outstanding += Math.max(Number(inv.total_amount) - Number(inv.paid_amount), 0)
      clientMap.set(key, curr)
    })
    const clientBreakdown = Array.from(clientMap.values()).sort((a, b) => b.invoiced - a.invoiced)

    return {
      totalInvoiced,
      totalCollected,
      totalOutstanding,
      invoiceCount: filteredInvoices.length,
      paidCount,
      overdueCount,
      collectionRate,
      monthly,
      methodBreakdown,
      clientBreakdown,
    }
  }, [filteredInvoices, filteredPayments])

  const symbol = organization?.currency_symbol || 'RM'
  const periodLabel = selectedYear === 'all' ? 'All Time' : `Year ${selectedYear}`

  const handleExportCsv = () => {
    exportCsv(
      `is-invoicing-${selectedYear}-invoices.csv`,
      ['Invoice No', 'Issue Date', 'Due Date', 'Client', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance'],
      filteredInvoices.map((i) => [
        i.invoice_number,
        i.issue_date,
        i.due_date || '',
        i.client_company || i.client_name,
        getDisplayInvoiceStatus(i),
        Number(i.subtotal).toFixed(2),
        Number(i.discount_amount).toFixed(2),
        Number(i.tax_amount).toFixed(2),
        Number(i.total_amount).toFixed(2),
        Number(i.paid_amount).toFixed(2),
        Math.max(Number(i.total_amount) - Number(i.paid_amount), 0).toFixed(2),
      ])
    )
  }

  const handleDownloadPdf = () => {
    if (!organization) return
    downloadReportPdf(
      {
        periodLabel,
        totalInvoiced: summary.totalInvoiced,
        totalCollected: summary.totalCollected,
        totalOutstanding: summary.totalOutstanding,
        invoiceCount: summary.invoiceCount,
        paidCount: summary.paidCount,
        methodBreakdown: summary.methodBreakdown,
        clientBreakdown: summary.clientBreakdown,
      },
      organization
    )
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Simple Reporting</h1>
          <p className="page-subtitle">Revenue collected, outstanding balances, and client breakdown for {periodLabel}</p>
        </div>
        <div className="header-actions">
          <select
            className="select"
            style={{ width: 130 }}
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Select report period"
          >
            {years.map((y) => (
              <option key={y} value={y}>Year {y}</option>
            ))}
            <option value="all">All Time</option>
          </select>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <FileDown size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownloadPdf}>
            <Download size={15} /> Download PDF
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Invoiced</div>
          <div className="kpi-value">{formatMoney(summary.totalInvoiced, symbol)}</div>
          <div className="kpi-foot">{summary.invoiceCount} active invoices</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Collected</div>
          <div className="kpi-value emerald">{formatMoney(summary.totalCollected, symbol)}</div>
          <div className="kpi-foot">{filteredPayments.length} receipts recorded</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Outstanding Balance</div>
          <div className="kpi-value warn">{formatMoney(summary.totalOutstanding, symbol)}</div>
          <div className="kpi-foot">{summary.overdueCount} overdue</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Collection Rate</div>
          <div className="kpi-value">{summary.collectionRate}%</div>
          <div className="kpi-foot">{summary.paidCount} paid in full</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Monthly Billed vs Collected ({periodLabel})</div>
            <div className="card-desc">Track cashflow rhythm across all twelve months</div>
          </div>
        </div>
        <div style={{ padding: '20px 18px 12px', height: 290 }}>
          {loading ? (
            <div style={{ paddingTop: 100, textAlign: 'center', color: 'var(--ink-muted)' }}>Loading chart...</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.monthly} barGap={5}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EEF2" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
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
                <Bar dataKey="invoiced" name="Invoiced" fill="#CBD5E1" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Bar dataKey="collected" name="Collected" fill="#0D6B5F" radius={[4, 4, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Collections by Payment Method</div>
          </div>
          {summary.methodBreakdown.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 18px' }}>
              <p style={{ marginBottom: 0 }}>No payments recorded in {periodLabel}.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th className="text-right">Receipts</th>
                    <th className="text-right">Total Collected</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {summary.methodBreakdown.map((m) => (
                    <tr key={m.method}>
                      <td className="cell-primary">{m.method}</td>
                      <td className="text-right">{m.count}</td>
                      <td className="text-right" style={{ fontWeight: 700, color: '#065F46' }}>
                        {formatMoney(m.total, symbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Revenue by Client</div>
          </div>
          {summary.clientBreakdown.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px 18px' }}>
              <p style={{ marginBottom: 0 }}>No invoices billed in {periodLabel}.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th className="text-right">Invoiced</th>
                    <th className="text-right">Paid</th>
                    <th className="text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {summary.clientBreakdown.map((c) => (
                    <tr key={c.client}>
                      <td className="cell-primary">{c.client}</td>
                      <td className="text-right">{formatMoney(c.invoiced, symbol)}</td>
                      <td className="text-right" style={{ color: '#065F46' }}>{formatMoney(c.paid, symbol)}</td>
                      <td className="text-right" style={{ fontWeight: 700, color: c.outstanding > 0 ? '#92400E' : '#065F46' }}>
                        {formatMoney(c.outstanding, symbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
