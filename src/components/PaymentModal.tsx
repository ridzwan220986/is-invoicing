import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { formatMoney, round2, todayIso } from '../lib/format'
import type { Invoice, PaymentMethod } from '../types/database'

const PAYMENT_METHODS: PaymentMethod[] = [
  'Bank Transfer',
  'DuitNow',
  'Online Banking',
  'Cash',
  'Card',
  'Cheque',
  'Other',
]

export interface PaymentFormValues {
  invoice_id: string
  payment_date: string
  amount: number
  payment_method: PaymentMethod
  reference_no: string
  notes: string
}

interface PaymentModalProps {
  open: boolean
  invoices: Invoice[]
  preselectedInvoice?: Invoice | null
  currencySymbol: string
  submitting: boolean
  onClose: () => void
  onSubmit: (values: PaymentFormValues) => Promise<void>
}

export function PaymentModal({
  open,
  invoices,
  preselectedInvoice,
  currencySymbol,
  submitting,
  onClose,
  onSubmit,
}: PaymentModalProps) {
  const payableInvoices = invoices.filter(
    (inv) => inv.status !== 'cancelled' && Number(inv.total_amount) - Number(inv.paid_amount) > 0.009
  )

  const [invoiceId, setInvoiceId] = useState('')
  const [paymentDate, setPaymentDate] = useState(todayIso())
  const [amount, setAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer')
  const [referenceNo, setReferenceNo] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const selectedInvoice =
    invoices.find((i) => i.id === invoiceId) ?? preselectedInvoice ?? payableInvoices[0] ?? null
  const balance = selectedInvoice
    ? round2(Math.max(Number(selectedInvoice.total_amount) - Number(selectedInvoice.paid_amount), 0))
    : 0

  useEffect(() => {
    if (!open) return
    setError(null)
    const target = preselectedInvoice ?? payableInvoices[0]
    setInvoiceId(target?.id ?? '')
    setPaymentDate(todayIso())
    setAmount(target ? String(round2(Math.max(Number(target.total_amount) - Number(target.paid_amount), 0))) : '')
    setPaymentMethod('Bank Transfer')
    setReferenceNo('')
    setNotes('')
  }, [open, preselectedInvoice?.id])

  const handleInvoiceChange = (nextId: string) => {
    setInvoiceId(nextId)
    const target = invoices.find((i) => i.id === nextId)
    if (target) {
      setAmount(String(round2(Math.max(Number(target.total_amount) - Number(target.paid_amount), 0))))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const numAmount = round2(Number(amount))
    if (!invoiceId) {
      setError('Select an invoice to record payment against.')
      return
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Payment amount must be greater than zero.')
      return
    }
    if (selectedInvoice && numAmount > balance + 0.01) {
      setError(`Amount exceeds remaining balance (${formatMoney(balance, currencySymbol)}).`)
      return
    }

    try {
      await onSubmit({
        invoice_id: invoiceId,
        payment_date: paymentDate,
        amount: numAmount,
        payment_method: paymentMethod,
        reference_no: referenceNo.trim(),
        notes: notes.trim(),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.')
    }
  }

  return (
    <Modal
      open={open}
      title="Record Payment & Issue Receipt"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            form="payment-record-form"
            className="btn btn-primary"
            disabled={submitting || !payableInvoices.length}
          >
            {submitting ? 'Recording...' : 'Save Receipt'}
          </button>
        </>
      }
    >
      <form id="payment-record-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <div className="alert-box alert-error">{error}</div>}
        {payableInvoices.length === 0 ? (
          <div className="alert-box alert-info">
            All invoices are currently paid in full or cancelled. Create an unpaid invoice first to record a payment receipt.
          </div>
        ) : (
          <>
            <div className="field">
              <label htmlFor="pay-invoice">Invoice *</label>
              <select
                id="pay-invoice"
                className="select"
                value={invoiceId}
                onChange={(e) => handleInvoiceChange(e.target.value)}
                required
              >
                {payableInvoices.map((inv) => {
                  const invBal = Math.max(Number(inv.total_amount) - Number(inv.paid_amount), 0)
                  return (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — {inv.client_company || inv.client_name} (Bal: {formatMoney(invBal, currencySymbol)})
                    </option>
                  )
                })}
              </select>
            </div>

            {selectedInvoice && (
              <div className="alert-box alert-info tabular" style={{ justifyContent: 'space-between' }}>
                <span>Invoice Total: <strong>{formatMoney(selectedInvoice.total_amount, currencySymbol)}</strong></span>
                <span>Balance Due: <strong>{formatMoney(balance, currencySymbol)}</strong></span>
              </div>
            )}

            <div className="form-grid">
              <div className="field">
                <label htmlFor="pay-amount">Amount Received ({currencySymbol}) *</label>
                <input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input tabular"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="pay-date">Payment Date *</label>
                <input
                  id="pay-date"
                  type="date"
                  className="input"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="pay-method">Payment Method</label>
                <select
                  id="pay-method"
                  className="select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pay-ref">Reference / Transaction No.</label>
                <input
                  id="pay-ref"
                  className="input"
                  placeholder="e.g. MBB-88412 or DuitNow ref"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="pay-notes">Notes</label>
              <textarea
                id="pay-notes"
                className="textarea"
                placeholder="Deposit / full settlement notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="form-hint">
              A sequential receipt number (e.g. RCP-2026-0001) is assigned automatically and the invoice balance &amp; status update immediately.
            </div>
          </>
        )}
      </form>
    </Modal>
  )
}
