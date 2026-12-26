import type { Invoice, InvoiceStatus, LineItem, QuotationStatus } from '../types/database'

export function formatMoney(amount: number | string | null | undefined, symbol = 'RM'): string {
  const num = Number(amount ?? 0)
  const safe = Number.isFinite(num) ? num : 0
  return `${symbol} ${safe.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const date = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`)
  if (Number.isNaN(date.getTime())) return dateStr
  return date.toLocaleDateString('en-MY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDaysIso(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(date.getTime())) return todayIso()
  date.setDate(date.getDate() + days)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function calcTotals(items: LineItem[], discountAmount: number, taxRate: number) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0
    const price = Number(item.unit_price) || 0
    return sum + round2(qty * price)
  }, 0)
  const safeDiscount = Math.min(Math.max(Number(discountAmount) || 0, 0), subtotal)
  const taxable = Math.max(subtotal - safeDiscount, 0)
  const safeTaxRate = Math.min(Math.max(Number(taxRate) || 0, 0), 100)
  const taxAmount = round2((taxable * safeTaxRate) / 100)
  const totalAmount = round2(taxable + taxAmount)
  return {
    subtotal: round2(subtotal),
    discountAmount: round2(safeDiscount),
    taxAmount,
    totalAmount,
  }
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function getDisplayInvoiceStatus(invoice: Pick<Invoice, 'status' | 'due_date' | 'total_amount' | 'paid_amount'>): InvoiceStatus {
  if (invoice.status === 'paid' || invoice.status === 'cancelled' || invoice.status === 'draft') {
    return invoice.status
  }
  const balance = Number(invoice.total_amount) - Number(invoice.paid_amount)
  if (Number(invoice.total_amount) > 0 && balance <= 0.009) return 'paid'
  if (invoice.due_date && invoice.due_date < todayIso() && balance > 0.009) {
    return 'overdue'
  }
  return Number(invoice.paid_amount) > 0 ? 'partial' : invoice.status
}

export function getStatusLabel(status: InvoiceStatus | QuotationStatus | string): string {
  switch (status) {
    case 'draft': return 'Draft'
    case 'sent': return 'Sent'
    case 'accepted': return 'Accepted'
    case 'rejected': return 'Rejected'
    case 'expired': return 'Expired'
    case 'converted': return 'Converted'
    case 'unpaid': return 'Unpaid'
    case 'partial': return 'Partial'
    case 'paid': return 'Paid'
    case 'overdue': return 'Overdue'
    case 'cancelled': return 'Cancelled'
    case 'pending': return 'Pending'
    case 'revoked': return 'Revoked'
    default: return status
  }
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'IS'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function exportCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const escape = (val: string | number | null | undefined) => {
    const s = String(val ?? '')
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replaceAll('"', '""')}"`
    }
    return s
  }
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
