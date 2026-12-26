import { supabase } from './supabase'
import { addDaysIso, todayIso } from './format'

export async function seedDemoWorkspaceData(orgId: string, userId: string) {
  // Update org bank & SSM details only if still empty
  const { data: org } = await supabase.from('organizations').select('*').eq('id', orgId).single()
  if (org && !org.bank_account_no) {
    await supabase
      .from('organizations')
      .update({
        registration_no: '202401038492 (1584339-K)',
        address: 'Suite 12-04, Menara Sentral, Jalan Stesen Sentral 5, 50470 Kuala Lumpur',
        phone: '+60 3-2710 4480',
        bank_name: 'Maybank Islamic Berhad',
        bank_account_name: org.name,
        bank_account_no: '5640 1612 8890',
        default_tax_label: 'SST',
        default_tax_rate: 6,
      })
      .eq('id', orgId)
  }

  // Clients
  const { data: clients, error: clientErr } = await supabase
    .from('clients')
    .insert([
      {
        organization_id: orgId,
        name: 'Farah Nadia',
        company_name: 'Awan Digital Sdn Bhd',
        email: 'accounts@awandigital.my',
        phone: '+60 12-345 8891',
        address: 'Bangsar South, 59200 Kuala Lumpur',
        registration_no: '202101012345',
        created_by: userId,
      },
      {
        organization_id: orgId,
        name: 'Daniel Tan',
        company_name: 'Harbor Logistics MY',
        email: 'finance@harborlogistics.my',
        phone: '+60 19-822 1040',
        address: 'Bandar Botanic, 41200 Klang, Selangor',
        registration_no: '201901055678',
        created_by: userId,
      },
      {
        organization_id: orgId,
        name: 'Siti Aishah',
        company_name: 'Kopi Rakyat Roasters',
        email: 'hello@kopirakyat.my',
        phone: '+60 17-410 9932',
        address: 'Jalan Chow Kit, 50350 Kuala Lumpur',
        registration_no: '202303098765',
        created_by: userId,
      },
    ])
    .select()

  if (clientErr || !clients || clients.length < 3) {
    throw clientErr ?? new Error('Failed to insert sample clients')
  }

  const today = todayIso()
  const monthAgo = addDaysIso(today, -32)
  const twoWeeksAgo = addDaysIso(today, -14)
  const twoMonthsAgo = addDaysIso(today, -62)

  // Quotation
  const { data: qt, error: qtErr } = await supabase
    .from('quotations')
    .insert({
      organization_id: orgId,
      client_id: clients[2].id,
      quotation_number: '',
      status: 'sent',
      issue_date: addDaysIso(today, -4),
      valid_until: addDaysIso(today, 26),
      client_name: clients[2].name,
      client_company: clients[2].company_name,
      client_email: clients[2].email,
      client_phone: clients[2].phone,
      client_address: clients[2].address,
      subtotal: 4800,
      discount_amount: 300,
      tax_label: 'SST',
      tax_rate: 6,
      tax_amount: 270,
      total_amount: 4770,
      notes: 'Includes two revision rounds and responsive mobile design.',
      terms: '50% deposit upon confirmation, 50% upon launch.',
      created_by: userId,
    })
    .select()
    .single()

  if (qtErr || !qt) throw qtErr ?? new Error('Failed to insert sample quotation')

  await supabase.from('quotation_items').insert([
    { organization_id: orgId, quotation_id: qt.id, description: 'Brand Landing Page UI & Build', quantity: 1, unit_price: 3500, line_total: 3500, sort_order: 0 },
    { organization_id: orgId, quotation_id: qt.id, description: 'Product Photography Art Direction', quantity: 1, unit_price: 1300, line_total: 1300, sort_order: 1 },
  ])

  // Paid invoice (last month)
  const { data: inv1 } = await supabase
    .from('invoices')
    .insert({
      organization_id: orgId,
      client_id: clients[0].id,
      invoice_number: '',
      status: 'unpaid',
      issue_date: twoMonthsAgo,
      due_date: addDaysIso(twoMonthsAgo, 14),
      client_name: clients[0].name,
      client_company: clients[0].company_name,
      client_email: clients[0].email,
      client_phone: clients[0].phone,
      client_address: clients[0].address,
      subtotal: 8500,
      discount_amount: 0,
      tax_label: 'SST',
      tax_rate: 6,
      tax_amount: 510,
      total_amount: 9010,
      paid_amount: 0,
      notes: 'Thank you for your continued partnership.',
      terms: org?.payment_terms ?? 'Payment due within 14 days.',
      created_by: userId,
    })
    .select()
    .single()

  // Partial invoice (recent)
  const { data: inv2 } = await supabase
    .from('invoices')
    .insert({
      organization_id: orgId,
      client_id: clients[1].id,
      invoice_number: '',
      status: 'unpaid',
      issue_date: monthAgo,
      due_date: addDaysIso(monthAgo, 14),
      client_name: clients[1].name,
      client_company: clients[1].company_name,
      client_email: clients[1].email,
      client_phone: clients[1].phone,
      client_address: clients[1].address,
      subtotal: 6000,
      discount_amount: 0,
      tax_label: 'SST',
      tax_rate: 6,
      tax_amount: 360,
      total_amount: 6360,
      paid_amount: 0,
      notes: 'Milestone billing for Warehouse Portal Phase 1.',
      terms: org?.payment_terms ?? 'Payment due within 14 days.',
      created_by: userId,
    })
    .select()
    .single()

  // Unpaid current invoice
  const { data: inv3 } = await supabase
    .from('invoices')
    .insert({
      organization_id: orgId,
      client_id: clients[0].id,
      invoice_number: '',
      status: 'unpaid',
      issue_date: twoWeeksAgo,
      due_date: addDaysIso(today, 10),
      client_name: clients[0].name,
      client_company: clients[0].company_name,
      client_email: clients[0].email,
      client_phone: clients[0].phone,
      client_address: clients[0].address,
      subtotal: 3200,
      discount_amount: 200,
      tax_label: 'SST',
      tax_rate: 6,
      tax_amount: 180,
      total_amount: 3180,
      paid_amount: 0,
      notes: 'Monthly maintenance & analytics retainer.',
      terms: org?.payment_terms ?? 'Payment due within 14 days.',
      created_by: userId,
    })
    .select()
    .single()

  if (inv1) {
    await supabase.from('invoice_items').insert([
      { organization_id: orgId, invoice_id: inv1.id, description: 'CRM Web App Architecture & Setup', quantity: 1, unit_price: 5500, line_total: 5500, sort_order: 0 },
      { organization_id: orgId, invoice_id: inv1.id, description: 'API Integration & QA Testing', quantity: 2, unit_price: 1500, line_total: 3000, sort_order: 1 },
    ])
    await supabase.from('payments').insert({
      organization_id: orgId,
      invoice_id: inv1.id,
      receipt_number: '',
      payment_date: addDaysIso(twoMonthsAgo, 7),
      amount: 9010,
      payment_method: 'Bank Transfer',
      reference_no: 'MBB-2026-88412',
      notes: 'Full settlement via Maybank2u.',
      received_by: userId,
    })
  }

  if (inv2) {
    await supabase.from('invoice_items').insert([
      { organization_id: orgId, invoice_id: inv2.id, description: 'Shipment Tracking Dashboard UI', quantity: 1, unit_price: 4200, line_total: 4200, sort_order: 0 },
      { organization_id: orgId, invoice_id: inv2.id, description: 'CSV Manifest Export Module', quantity: 1, unit_price: 1800, line_total: 1800, sort_order: 1 },
    ])
    await supabase.from('payments').insert({
      organization_id: orgId,
      invoice_id: inv2.id,
      receipt_number: '',
      payment_date: addDaysIso(monthAgo, 5),
      amount: 3180,
      payment_method: 'DuitNow',
      reference_no: 'DN-88301294',
      notes: '50% kickoff deposit received.',
      received_by: userId,
    })
  }

  if (inv3) {
    await supabase.from('invoice_items').insert([
      { organization_id: orgId, invoice_id: inv3.id, description: 'Cloud Ops & Support Retainer', quantity: 1, unit_price: 2400, line_total: 2400, sort_order: 0 },
      { organization_id: orgId, invoice_id: inv3.id, description: 'Performance Audit Report', quantity: 1, unit_price: 800, line_total: 800, sort_order: 1 },
    ])
  }
}
