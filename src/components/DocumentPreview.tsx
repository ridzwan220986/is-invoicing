import { ArrowRightCircle, CreditCard, Download } from 'lucide-react'
import { Modal } from './Modal'
import { StatusBadge } from './StatusBadge'
import { formatDate, formatMoney, getDisplayInvoiceStatus } from '../lib/format'
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf'
import type { Invoice, Organization, Quotation } from '../types/database'

interface DocumentPreviewProps {
  open: boolean
  organization: Organization
  invoice?: Invoice | null
  quotation?: Quotation | null
  canWrite: boolean
  onClose: () => void
  onRecordPayment?: (invoice: Invoice) => void
  onConvertToInvoice?: (quotation: Quotation) => void
}

export function DocumentPreviewModal({
  open,
  organization,
  invoice,
  quotation,
  canWrite,
  onClose,
  onRecordPayment,
  onConvertToInvoice,
}: DocumentPreviewProps) {
  const doc = invoice ?? quotation
  if (!doc) return null

  const isInvoice = Boolean(invoice)
  const symbol = organization.currency_symbol || 'RM'
  const items = invoice ? invoice.invoice_items ?? [] : quotation?.quotation_items ?? []
  const displayStatus = invoice ? getDisplayInvoiceStatus(invoice) : quotation!.status
  const balance = invoice ? Math.max(Number(invoice.total_amount) - Number(invoice.paid_amount), 0) : 0
  const docNumber = invoice ? invoice.invoice_number : quotation!.quotation_number

  return (
    <Modal
      open={open}
      title={`${isInvoice ? 'Invoice' : 'Quotation'} Preview — ${docNumber}`}
      onClose={onClose}
      size="preview"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {!isInvoice && quotation && canWrite && !quotation.converted_invoice_id && onConvertToInvoice && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => onConvertToInvoice(quotation)}
            >
              <ArrowRightCircle size={16} /> Convert to Invoice
            </button>
          )}
          {isInvoice && invoice && canWrite && balance > 0.009 && displayStatus !== 'cancelled' && onRecordPayment && (
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => onRecordPayment(invoice)}
            >
              <CreditCard size={16} /> Record Payment
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (invoice) downloadInvoicePdf(invoice, organization)
              else if (quotation) downloadQuotationPdf(quotation, organization)
            }}
          >
            <Download size={16} /> Download PDF
          </button>
        </>
      }
    >
      <div className="paper-sheet">
        <div className="paper-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: '#0D2622',
                  color: '#34D399',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                IS
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#0F172A' }}>{organization.name}</div>
                {organization.registration_no && (
                  <div style={{ fontSize: 12, color: '#64748B' }}>SSM / Reg No: {organization.registration_no}</div>
                )}
              </div>
            </div>
            <div style={{ marginTop: 10, fontSize: 12.5, color: '#475569', maxWidth: 320 }}>
              {organization.address && <div>{organization.address}</div>}
              <div>{[organization.phone, organization.email].filter(Boolean).join(' • ')}</div>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div className="paper-doc-type">{isInvoice ? 'INVOICE' : 'QUOTATION'}</div>
            <div className="mono" style={{ fontWeight: 600, marginTop: 4, color: '#0F172A' }}>
              {docNumber}
            </div>
            <div style={{ marginTop: 8 }}>
              <StatusBadge status={displayStatus} />
            </div>
          </div>
        </div>

        <div className="paper-meta-grid">
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748B', marginBottom: 4 }}>
              {isInvoice ? 'Bill To' : 'Prepared For'}
            </div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0F172A' }}>
              {doc.client_company || doc.client_name}
            </div>
            {doc.client_company && <div style={{ fontSize: 13, color: '#334155' }}>Attn: {doc.client_name}</div>}
            {doc.client_email && <div style={{ fontSize: 12.5, color: '#64748B' }}>{doc.client_email}</div>}
            {doc.client_phone && <div style={{ fontSize: 12.5, color: '#64748B' }}>{doc.client_phone}</div>}
            {doc.client_address && <div style={{ fontSize: 12.5, color: '#64748B', maxWidth: 280 }}>{doc.client_address}</div>}
          </div>

          <div className="paper-meta-box tabular">
            <div className="paper-meta-row">
              <span style={{ color: '#64748B' }}>Issue Date</span>
              <strong>{formatDate(doc.issue_date)}</strong>
            </div>
            <div className="paper-meta-row">
              <span style={{ color: '#64748B' }}>{isInvoice ? 'Due Date' : 'Valid Until'}</span>
              <strong>{formatDate(invoice ? invoice.due_date : quotation?.valid_until)}</strong>
            </div>
            <div className="paper-meta-row">
              <span style={{ color: '#64748B' }}>{isInvoice ? 'Balance Due' : 'Quoted Total'}</span>
              <strong style={{ color: '#0D2622' }}>
                {formatMoney(isInvoice ? balance : doc.total_amount, symbol)}
              </strong>
            </div>
          </div>
        </div>

        <table className="paper-table">
          <thead>
            <tr>
              <th style={{ width: '52%' }}>Description</th>
              <th style={{ width: '12%', textAlign: 'right' }}>Qty</th>
              <th style={{ width: '18%', textAlign: 'right' }}>Unit Price</th>
              <th style={{ width: '18%', textAlign: 'right' }}>Amount</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {items.map((item, idx) => (
              <tr key={item.id ?? idx}>
                <td>{item.description}</td>
                <td className="text-right">{Number(item.quantity)}</td>
                <td className="text-right">{formatMoney(item.unit_price, symbol)}</td>
                <td className="text-right" style={{ fontWeight: 600 }}>{formatMoney(item.line_total, symbol)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="paper-bottom">
          <div style={{ flex: 1, minWidth: 230 }}>
            {isInvoice && (organization.bank_name || organization.bank_account_no) && (
              <div className="paper-bank-box">
                <div style={{ fontSize: 11, fontWeight: 700, color: '#0D6B5F', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                  Bank / Payment Details
                </div>
                {organization.bank_name && <div>Bank: <strong>{organization.bank_name}</strong></div>}
                {organization.bank_account_name && <div>Name: {organization.bank_account_name}</div>}
                {organization.bank_account_no && <div className="mono" style={{ marginTop: 2, fontWeight: 600 }}>{organization.bank_account_no}</div>}
              </div>
            )}
            {doc.notes && (
              <div style={{ marginTop: 14, fontSize: 12.5, color: '#475569' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#64748B', marginBottom: 2 }}>Notes</div>
                {doc.notes}
              </div>
            )}
            {doc.terms && (
              <div style={{ marginTop: 10, fontSize: 12, color: '#64748B' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Terms</div>
                {doc.terms}
              </div>
            )}
          </div>

          <div className="totals-panel tabular" style={{ minWidth: 260 }}>
            <div className="totals-row">
              <span>Subtotal</span>
              <span>{formatMoney(doc.subtotal, symbol)}</span>
            </div>
            {Number(doc.discount_amount) > 0 && (
              <div className="totals-row" style={{ color: '#991B1B' }}>
                <span>Discount</span>
                <span>- {formatMoney(doc.discount_amount, symbol)}</span>
              </div>
            )}
            {Number(doc.tax_rate) > 0 && (
              <div className="totals-row">
                <span>{doc.tax_label || 'Tax'} ({Number(doc.tax_rate)}%)</span>
                <span>{formatMoney(doc.tax_amount, symbol)}</span>
              </div>
            )}
            <div className="totals-row grand">
              <span>Total</span>
              <span>{formatMoney(doc.total_amount, symbol)}</span>
            </div>
            {invoice && Number(invoice.paid_amount) > 0 && (
              <>
                <div className="totals-row" style={{ color: '#065F46', fontWeight: 600 }}>
                  <span>Paid</span>
                  <span>- {formatMoney(invoice.paid_amount, symbol)}</span>
                </div>
                <div className="totals-row" style={{ fontWeight: 800, color: '#0D2622' }}>
                  <span>Balance Due</span>
                  <span>{formatMoney(balance, symbol)}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}
