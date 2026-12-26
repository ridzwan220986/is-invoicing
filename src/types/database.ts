export type UserRole = 'admin' | 'staff' | 'viewer'

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted'

export type InvoiceStatus =
  | 'draft'
  | 'unpaid'
  | 'partial'
  | 'paid'
  | 'overdue'
  | 'cancelled'

export type PaymentMethod =
  | 'Bank Transfer'
  | 'DuitNow'
  | 'Cash'
  | 'Card'
  | 'Cheque'
  | 'Online Banking'
  | 'Other'

export interface Organization {
  id: string
  name: string
  registration_no: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  bank_name: string | null
  bank_account_no: string | null
  bank_account_name: string | null
  currency: string
  currency_symbol: string
  default_tax_label: string
  default_tax_rate: number
  payment_terms: string
  quotation_prefix: string
  invoice_prefix: string
  receipt_prefix: string
  next_quotation_seq: number
  next_invoice_seq: number
  next_receipt_seq: number
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  organization_id: string
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface UserInvite {
  id: string
  organization_id: string
  email: string
  full_name: string
  role: UserRole
  status: 'pending' | 'accepted' | 'revoked'
  invited_by: string | null
  created_at: string
}

export interface Client {
  id: string
  organization_id: string
  name: string
  company_name: string | null
  email: string | null
  phone: string | null
  address: string | null
  registration_no: string | null
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface LineItem {
  id?: string
  description: string
  quantity: number
  unit_price: number
  line_total: number
  sort_order: number
}

export interface Quotation {
  id: string
  organization_id: string
  client_id: string | null
  quotation_number: string
  status: QuotationStatus
  issue_date: string
  valid_until: string | null
  client_name: string
  client_company: string | null
  client_email: string | null
  client_phone: string | null
  client_address: string | null
  subtotal: number
  discount_amount: number
  tax_label: string
  tax_rate: number
  tax_amount: number
  total_amount: number
  notes: string | null
  terms: string | null
  converted_invoice_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  quotation_items?: LineItem[]
}

export interface Invoice {
  id: string
  organization_id: string
  client_id: string | null
  quotation_id: string | null
  invoice_number: string
  status: InvoiceStatus
  issue_date: string
  due_date: string | null
  client_name: string
  client_company: string | null
  client_email: string | null
  client_phone: string | null
  client_address: string | null
  subtotal: number
  discount_amount: number
  tax_label: string
  tax_rate: number
  tax_amount: number
  total_amount: number
  paid_amount: number
  notes: string | null
  terms: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  invoice_items?: LineItem[]
  payments?: Payment[]
}

export interface Payment {
  id: string
  organization_id: string
  invoice_id: string
  receipt_number: string
  payment_date: string
  amount: number
  payment_method: PaymentMethod
  reference_no: string | null
  notes: string | null
  received_by: string | null
  created_at: string
  invoices?: Pick<
    Invoice,
    'invoice_number' | 'client_name' | 'client_company' | 'client_email' | 'total_amount' | 'paid_amount'
  > | null
}
