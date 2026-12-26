import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Invoice, LineItem, Organization, Payment, Quotation } from '../types/database'
import { formatDate, formatMoney, getDisplayInvoiceStatus, getStatusLabel } from './format'

const PRIMARY: [number, number, number] = [13, 38, 34]      // #0D2622
const ACCENT: [number, number, number] = [13, 107, 95]      // #0D6B5F
const EMERALD: [number, number, number] = [5, 150, 105]     // #059669
const SLATE: [number, number, number] = [15, 23, 42]        // #0F172A
const MUTED: [number, number, number] = [100, 116, 139]     // #64748B
const LINE: [number, number, number] = [226, 232, 240]      // #E2E8F0
const SURFACE: [number, number, number] = [248, 250, 252]   // #F8FAFC

function addDocumentHeader(
  doc: jsPDF,
  org: Organization,
  docTitle: string,
  docNumber: string,
  badgeText?: string,
  badgeColor: [number, number, number] = ACCENT
): number {
  const pageWidth = doc.internal.pageSize.getWidth()

  // Top dark accent bar
  doc.setFillColor(...PRIMARY)
  doc.rect(0, 0, pageWidth, 8, 'F')

  // Brand monogram square
  doc.setFillColor(...PRIMARY)
  doc.roundedRect(16, 18, 13, 13, 2.5, 2.5, 'F')
  doc.setTextColor(52, 211, 153)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('IS', 22.5, 26.2, { align: 'center' })

  // Company details (left)
  doc.setTextColor(...SLATE)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(org.name || 'Is Invoicing', 33, 23.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED)
  let leftY = 28.5
  if (org.registration_no) {
    doc.text(`Reg / SSM No: ${org.registration_no}`, 33, leftY)
    leftY += 4.2
  }
  if (org.address) {
    const addrLines = doc.splitTextToSize(org.address, 82)
    doc.text(addrLines, 33, leftY)
    leftY += addrLines.length * 4
  }
  const contactParts = [org.phone, org.email, org.website].filter(Boolean)
  if (contactParts.length > 0) {
    const contactLines = doc.splitTextToSize(contactParts.join('  •  '), 85)
    doc.text(contactLines, 33, leftY)
    leftY += contactLines.length * 4
  }

  // Document type & number (right)
  doc.setTextColor(...PRIMARY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.text(docTitle, pageWidth - 16, 25, { align: 'right' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(...SLATE)
  doc.text(docNumber, pageWidth - 16, 32, { align: 'right' })

  if (badgeText) {
    doc.setFontSize(8)
    const badgeW = Math.max(doc.getTextWidth(badgeText) + 10, 22)
    doc.setFillColor(...badgeColor)
    doc.roundedRect(pageWidth - 16 - badgeW, 35.5, badgeW, 6.5, 2, 2, 'F')
    doc.setTextColor(255, 255, 255)
    doc.text(badgeText, pageWidth - 16 - badgeW / 2, 40, { align: 'center' })
  }

  const dividerY = Math.max(leftY + 6, 48)
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.4)
  doc.line(16, dividerY, pageWidth - 16, dividerY)
  return dividerY + 8
}

function addItemsTable(doc: jsPDF, items: LineItem[], startY: number, symbol: string): number {
  const rows = items.map((item, idx) => [
    String(idx + 1),
    item.description,
    Number(item.quantity).toLocaleString('en-MY', { maximumFractionDigits: 2 }),
    formatMoney(item.unit_price, symbol),
    formatMoney(item.line_total, symbol),
  ])

  autoTable(doc, {
    startY,
    head: [['#', 'Description', 'Qty', 'Unit Price', 'Amount']],
    body: rows.length > 0 ? rows : [['1', 'No items listed', '0', formatMoney(0, symbol), formatMoney(0, symbol)]],
    margin: { left: 16, right: 16 },
    theme: 'plain',
    headStyles: {
      fillColor: PRIMARY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: { top: 3.5, right: 3.5, bottom: 3.5, left: 3.5 },
    },
    bodyStyles: {
      fontSize: 9,
      textColor: SLATE,
      cellPadding: { top: 3.5, right: 3.5, bottom: 3.5, left: 3.5 },
      lineColor: LINE,
      lineWidth: { bottom: 0.25 },
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', textColor: MUTED },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 18, halign: 'right' },
      3: { cellWidth: 34, halign: 'right' },
      4: { cellWidth: 36, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [252, 253, 254] },
  })

  return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY + 25
}

function addPageFooters(doc: jsPDF, org: Organization, docNumber: string) {
  const pageCount = doc.getNumberOfPages()
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.3)
    doc.line(16, pageHeight - 14, pageWidth - 16, pageHeight - 14)
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.setFont('helvetica', 'normal')
    doc.text(`${org.name || 'Is Invoicing'}  •  ${docNumber}  •  Generated via Is Invoicing`, 16, pageHeight - 9)
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 16, pageHeight - 9, { align: 'right' })
  }
}

export function downloadInvoicePdf(invoice: Invoice, org: Organization) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const symbol = org.currency_symbol || 'RM'
  const pageWidth = doc.internal.pageSize.getWidth()
  const displayStatus = getDisplayInvoiceStatus(invoice)
  const balance = Math.max(Number(invoice.total_amount) - Number(invoice.paid_amount), 0)

  const badgeColor: [number, number, number] =
    displayStatus === 'paid'
      ? EMERALD
      : displayStatus === 'overdue'
        ? [220, 38, 38]
        : displayStatus === 'partial'
          ? [217, 119, 6]
          : ACCENT

  let y = addDocumentHeader(
    doc,
    org,
    'INVOICE',
    invoice.invoice_number,
    getStatusLabel(displayStatus).toUpperCase(),
    badgeColor
  )

  // Bill To & Metadata
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text('BILL TO', 16, y)
  doc.text('INVOICE DETAILS', pageWidth - 82, y)

  doc.setFontSize(10.5)
  doc.setTextColor(...SLATE)
  let clientY = y + 5.5
  doc.text(invoice.client_company || invoice.client_name, 16, clientY)
  clientY += 4.8
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  if (invoice.client_company && invoice.client_name) {
    doc.text(`Attn: ${invoice.client_name}`, 16, clientY)
    clientY += 4.2
  }
  doc.setTextColor(...MUTED)
  if (invoice.client_email) {
    doc.text(invoice.client_email, 16, clientY)
    clientY += 4.2
  }
  if (invoice.client_phone) {
    doc.text(invoice.client_phone, 16, clientY)
    clientY += 4.2
  }
  if (invoice.client_address) {
    const lines = doc.splitTextToSize(invoice.client_address, 82)
    doc.text(lines, 16, clientY)
    clientY += lines.length * 4
  }

  // Right metadata box
  doc.setFillColor(...SURFACE)
  doc.roundedRect(pageWidth - 84, y + 2.5, 68, 25, 2, 2, 'F')
  doc.setDrawColor(...LINE)
  doc.roundedRect(pageWidth - 84, y + 2.5, 68, 25, 2, 2, 'S')

  const metaRows: Array<[string, string]> = [
    ['Issue Date', formatDate(invoice.issue_date)],
    ['Due Date', formatDate(invoice.due_date)],
    ['Balance Due', formatMoney(balance, symbol)],
  ]
  let metaY = y + 9.2
  metaRows.forEach(([label, val], idx) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(...MUTED)
    doc.text(label, pageWidth - 79, metaY)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(idx === 2 && balance > 0 ? PRIMARY : SLATE))
    doc.text(val, pageWidth - 20, metaY, { align: 'right' })
    metaY += 6.8
  })

  y = Math.max(clientY + 6, y + 36)
  y = addItemsTable(doc, invoice.invoice_items ?? [], y, symbol) + 8

  // Totals & Payment Info side by side
  if (y > 220) {
    doc.addPage()
    y = 20
  }

  // Left: Payment details
  let leftEndY = y
  if (org.bank_name || org.bank_account_no) {
    doc.setFillColor(...SURFACE)
    doc.roundedRect(16, y, 88, 28, 2, 2, 'F')
    doc.setDrawColor(...LINE)
    doc.roundedRect(16, y, 88, 28, 2, 2, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...ACCENT)
    doc.text('PAYMENT / BANK DETAILS', 21, y + 6.5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...SLATE)
    let by = y + 12.2
    if (org.bank_name) {
      doc.text(`Bank: ${org.bank_name}`, 21, by)
      by += 4.6
    }
    if (org.bank_account_name) {
      doc.text(`Account Name: ${org.bank_account_name}`, 21, by)
      by += 4.6
    }
    if (org.bank_account_no) {
      doc.setFont('helvetica', 'bold')
      doc.text(`Account No: ${org.bank_account_no}`, 21, by)
    }
    leftEndY = y + 33
  }

  // Right: Totals summary
  const sumX = pageWidth - 88
  let sy = y + 4
  const drawSumRow = (label: string, value: string, bold = false, color = SLATE) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(bold ? 10 : 9)
    doc.setTextColor(...(bold ? color : MUTED))
    doc.text(label, sumX, sy)
    doc.setTextColor(...color)
    doc.text(value, pageWidth - 16, sy, { align: 'right' })
    sy += bold ? 7 : 5.6
  }

  drawSumRow('Subtotal', formatMoney(invoice.subtotal, symbol))
  if (Number(invoice.discount_amount) > 0) {
    drawSumRow('Discount', `- ${formatMoney(invoice.discount_amount, symbol)}`, false, [185, 28, 28])
  }
  if (Number(invoice.tax_rate) > 0) {
    drawSumRow(`${invoice.tax_label || 'Tax'} (${Number(invoice.tax_rate)}%)`, formatMoney(invoice.tax_amount, symbol))
  }
  doc.setDrawColor(...LINE)
  doc.line(sumX, sy - 2, pageWidth - 16, sy - 2)
  sy += 3
  drawSumRow('Total Amount', formatMoney(invoice.total_amount, symbol), true, PRIMARY)

  if (Number(invoice.paid_amount) > 0) {
    drawSumRow('Amount Paid', `- ${formatMoney(invoice.paid_amount, symbol)}`, false, EMERALD)
  }

  doc.setFillColor(...(balance <= 0.009 ? ([236, 253, 245] as [number, number, number]) : PRIMARY))
  doc.roundedRect(sumX - 3, sy - 2.5, 75, 10, 1.8, 1.8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...(balance <= 0.009 ? EMERALD : ([255, 255, 255] as [number, number, number])))
  doc.text(balance <= 0.009 ? 'PAID IN FULL' : 'BALANCE DUE', sumX, sy + 4)
  doc.text(formatMoney(balance, symbol), pageWidth - 19, sy + 4, { align: 'right' })

  let noteY = Math.max(leftEndY, sy + 16)
  if (invoice.notes) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text('NOTES', 16, noteY)
    noteY += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...SLATE)
    const lines = doc.splitTextToSize(invoice.notes, pageWidth - 32)
    doc.text(lines, 16, noteY)
    noteY += lines.length * 4 + 4
  }
  if (invoice.terms) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text('TERMS & CONDITIONS', 16, noteY)
    noteY += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    const lines = doc.splitTextToSize(invoice.terms, pageWidth - 32)
    doc.text(lines, 16, noteY)
  }

  addPageFooters(doc, org, invoice.invoice_number)
  doc.save(`${invoice.invoice_number}.pdf`)
}

export function downloadQuotationPdf(quotation: Quotation, org: Organization) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const symbol = org.currency_symbol || 'RM'
  const pageWidth = doc.internal.pageSize.getWidth()

  let y = addDocumentHeader(
    doc,
    org,
    'QUOTATION',
    quotation.quotation_number,
    getStatusLabel(quotation.status).toUpperCase(),
    quotation.status === 'accepted' || quotation.status === 'converted' ? EMERALD : ACCENT
  )

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text('PREPARED FOR', 16, y)
  doc.text('QUOTATION DETAILS', pageWidth - 82, y)

  doc.setFontSize(10.5)
  doc.setTextColor(...SLATE)
  let clientY = y + 5.5
  doc.text(quotation.client_company || quotation.client_name, 16, clientY)
  clientY += 4.8
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  if (quotation.client_company && quotation.client_name) {
    doc.text(`Attn: ${quotation.client_name}`, 16, clientY)
    clientY += 4.2
  }
  doc.setTextColor(...MUTED)
  if (quotation.client_email) {
    doc.text(quotation.client_email, 16, clientY)
    clientY += 4.2
  }
  if (quotation.client_phone) {
    doc.text(quotation.client_phone, 16, clientY)
    clientY += 4.2
  }
  if (quotation.client_address) {
    const lines = doc.splitTextToSize(quotation.client_address, 82)
    doc.text(lines, 16, clientY)
    clientY += lines.length * 4
  }

  doc.setFillColor(...SURFACE)
  doc.roundedRect(pageWidth - 84, y + 2.5, 68, 25, 2, 2, 'F')
  doc.setDrawColor(...LINE)
  doc.roundedRect(pageWidth - 84, y + 2.5, 68, 25, 2, 2, 'S')

  const metaRows: Array<[string, string]> = [
    ['Issue Date', formatDate(quotation.issue_date)],
    ['Valid Until', formatDate(quotation.valid_until)],
    ['Total Estimate', formatMoney(quotation.total_amount, symbol)],
  ]
  let metaY = y + 9.2
  metaRows.forEach(([label, val], idx) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(...MUTED)
    doc.text(label, pageWidth - 79, metaY)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...(idx === 2 ? PRIMARY : SLATE))
    doc.text(val, pageWidth - 20, metaY, { align: 'right' })
    metaY += 6.8
  })

  y = Math.max(clientY + 6, y + 36)
  y = addItemsTable(doc, quotation.quotation_items ?? [], y, symbol) + 8

  if (y > 220) {
    doc.addPage()
    y = 20
  }

  const sumX = pageWidth - 88
  let sy = y + 4
  const drawSumRow = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text(label, sumX, sy)
    doc.setTextColor(...SLATE)
    doc.text(value, pageWidth - 16, sy, { align: 'right' })
    sy += 5.6
  }
  drawSumRow('Subtotal', formatMoney(quotation.subtotal, symbol))
  if (Number(quotation.discount_amount) > 0) {
    drawSumRow('Discount', `- ${formatMoney(quotation.discount_amount, symbol)}`)
  }
  if (Number(quotation.tax_rate) > 0) {
    drawSumRow(`${quotation.tax_label || 'Tax'} (${Number(quotation.tax_rate)}%)`, formatMoney(quotation.tax_amount, symbol))
  }
  doc.setFillColor(...PRIMARY)
  doc.roundedRect(sumX - 3, sy, 75, 10, 1.8, 1.8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(255, 255, 255)
  doc.text('QUOTED TOTAL', sumX, sy + 6.5)
  doc.text(formatMoney(quotation.total_amount, symbol), pageWidth - 19, sy + 6.5, { align: 'right' })

  let noteY = sy + 18
  if (quotation.notes) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text('NOTES', 16, noteY)
    noteY += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...SLATE)
    const lines = doc.splitTextToSize(quotation.notes, pageWidth - 32)
    doc.text(lines, 16, noteY)
    noteY += lines.length * 4 + 4
  }
  if (quotation.terms) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text('TERMS & CONDITIONS', 16, noteY)
    noteY += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    const lines = doc.splitTextToSize(quotation.terms, pageWidth - 32)
    doc.text(lines, 16, noteY)
    noteY += lines.length * 4 + 12
  }

  // Acceptance signature line
  const sigY = Math.min(Math.max(noteY + 12, 232), 255)
  doc.setDrawColor(...LINE)
  doc.line(16, sigY, 86, sigY)
  doc.line(pageWidth - 86, sigY, pageWidth - 16, sigY)
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text(`Authorized Signature (${org.name})`, 16, sigY + 4.5)
  doc.text('Customer Acceptance & Date', pageWidth - 86, sigY + 4.5)

  addPageFooters(doc, org, quotation.quotation_number)
  doc.save(`${quotation.quotation_number}.pdf`)
}

export function downloadReceiptPdf(
  payment: Payment,
  org: Organization,
  invoiceInfo?: {
    invoice_number: string
    client_name: string
    client_company?: string | null
    client_email?: string | null
    total_amount: number
    paid_amount: number
  } | null
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const symbol = org.currency_symbol || 'RM'
  const pageWidth = doc.internal.pageSize.getWidth()

  let y = addDocumentHeader(
    doc,
    org,
    'RECEIPT',
    payment.receipt_number,
    'PAYMENT RECEIVED',
    EMERALD
  )

  // Hero received box
  doc.setFillColor(236, 253, 245)
  doc.roundedRect(16, y, pageWidth - 32, 30, 3, 3, 'F')
  doc.setDrawColor(167, 243, 208)
  doc.roundedRect(16, y, pageWidth - 32, 30, 3, 3, 'S')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...EMERALD)
  doc.text('AMOUNT RECEIVED', 24, y + 10)

  doc.setFontSize(24)
  doc.setTextColor(...PRIMARY)
  doc.text(formatMoney(payment.amount, symbol), 24, y + 22)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...MUTED)
  doc.text(`Payment Date: ${formatDate(payment.payment_date)}`, pageWidth - 24, y + 12, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...SLATE)
  doc.text(`Method: ${payment.payment_method}`, pageWidth - 24, y + 20, { align: 'right' })

  y += 40

  const inv = invoiceInfo ?? payment.invoices
  const balanceAfter = inv ? Math.max(Number(inv.total_amount) - Number(inv.paid_amount), 0) : null

  const detailsRows = [
    ['Receipt Number', payment.receipt_number],
    ['Payment Date', formatDate(payment.payment_date)],
    ['Received From', inv?.client_company ? `${inv.client_company} (${inv.client_name})` : inv?.client_name || 'Customer'],
    ['Invoice Reference', inv?.invoice_number || '—'],
    ['Payment Method', payment.payment_method],
    ['Transaction / Ref No.', payment.reference_no || '—'],
    ...(inv
      ? [
          ['Invoice Total', formatMoney(inv.total_amount, symbol)],
          ['Total Paid to Date', formatMoney(inv.paid_amount, symbol)],
          ['Remaining Balance', formatMoney(balanceAfter ?? 0, symbol)],
        ]
      : []),
  ]

  autoTable(doc, {
    startY: y,
    body: detailsRows,
    margin: { left: 16, right: 16 },
    theme: 'plain',
    styles: {
      fontSize: 9.5,
      cellPadding: { top: 4, right: 5, bottom: 4, left: 5 },
      lineColor: LINE,
      lineWidth: { bottom: 0.3 },
    },
    columnStyles: {
      0: { cellWidth: 60, textColor: MUTED, fontStyle: 'bold' },
      1: { cellWidth: 'auto', textColor: SLATE, halign: 'right' },
    },
  })

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60) + 12

  if (payment.notes) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(...MUTED)
    doc.text('PAYMENT NOTES', 16, y)
    y += 5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...SLATE)
    doc.text(doc.splitTextToSize(payment.notes, pageWidth - 32), 16, y)
    y += 14
  }

  doc.setFont('helvetica', 'italic')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED)
  doc.text('This is a computer-generated official receipt. No signature is required.', 16, Math.max(y, 195))

  addPageFooters(doc, org, payment.receipt_number)
  doc.save(`${payment.receipt_number}.pdf`)
}

export interface ReportSummaryPayload {
  periodLabel: string
  totalInvoiced: number
  totalCollected: number
  totalOutstanding: number
  invoiceCount: number
  paidCount: number
  methodBreakdown: Array<{ method: string; total: number; count: number }>
  clientBreakdown: Array<{ client: string; invoiced: number; paid: number; outstanding: number }>
}

export function downloadReportPdf(report: ReportSummaryPayload, org: Organization) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const symbol = org.currency_symbol || 'RM'
  const pageWidth = doc.internal.pageSize.getWidth()

  let y = addDocumentHeader(
    doc,
    org,
    'FINANCIAL REPORT',
    report.periodLabel,
    'SUMMARY',
    ACCENT
  )

  const boxW = (pageWidth - 32 - 8) / 3
  const kpis = [
    { label: 'TOTAL INVOICED', value: formatMoney(report.totalInvoiced, symbol), sub: `${report.invoiceCount} invoices` },
    { label: 'TOTAL COLLECTED', value: formatMoney(report.totalCollected, symbol), sub: `${report.paidCount} paid in full` },
    { label: 'OUTSTANDING', value: formatMoney(report.totalOutstanding, symbol), sub: 'Balance pending' },
  ]
  kpis.forEach((kpi, idx) => {
    const x = 16 + idx * (boxW + 4)
    doc.setFillColor(...SURFACE)
    doc.roundedRect(x, y, boxW, 24, 2, 2, 'F')
    doc.setDrawColor(...LINE)
    doc.roundedRect(x, y, boxW, 24, 2, 2, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(kpi.label, x + 4.5, y + 7)
    doc.setFontSize(12)
    doc.setTextColor(...(idx === 1 ? EMERALD : PRIMARY))
    doc.text(kpi.value, x + 4.5, y + 15)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(kpi.sub, x + 4.5, y + 20.5)
  })

  y += 34
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...PRIMARY)
  doc.text('Collections by Payment Method', 16, y)

  autoTable(doc, {
    startY: y + 3,
    head: [['Payment Method', 'Receipts', 'Total Collected']],
    body: report.methodBreakdown.length
      ? report.methodBreakdown.map((m) => [m.method, String(m.count), formatMoney(m.total, symbol)])
      : [['No payments in period', '0', formatMoney(0, symbol)]],
    margin: { left: 16, right: 16 },
    headStyles: { fillColor: PRIMARY, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 9, textColor: SLATE },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
  })

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30) + 12
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...PRIMARY)
  doc.text('Client Revenue Summary', 16, y)

  autoTable(doc, {
    startY: y + 3,
    head: [['Client', 'Invoiced', 'Paid', 'Outstanding']],
    body: report.clientBreakdown.length
      ? report.clientBreakdown.map((c) => [
          c.client,
          formatMoney(c.invoiced, symbol),
          formatMoney(c.paid, symbol),
          formatMoney(c.outstanding, symbol),
        ])
      : [['No invoices in period', formatMoney(0, symbol), formatMoney(0, symbol), formatMoney(0, symbol)]],
    margin: { left: 16, right: 16 },
    headStyles: { fillColor: PRIMARY, textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 9, textColor: SLATE },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
  })

  addPageFooters(doc, org, `REPORT-${report.periodLabel.replace(/\s+/g, '-')}`)
  doc.save(`Is-Invoicing-Report-${report.periodLabel.replace(/\s+/g, '-')}.pdf`)
}
