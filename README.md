# Is Invoicing

Simple invoicing system complete with **Quotations**, **Invoices with A4 PDF export**, **Receipt Payment Records**, **Simple Reporting**, **Clients Directory**, and **User Management** — powered by React, TypeScript, Vite, Supabase, and Netlify.

## Features

- **Login / Register** with Supabase Auth (auto-creates an isolated business workspace or joins an existing workspace via pending team invite email)
- **Dashboard** showing Total Collected, Total Invoiced, Outstanding Balance, Open Quotations, 6-month revenue chart, recent invoices & receipts, and optional 1-click sample data loader
- **Quotations** CRUD, status tracking, live line-item totals, A4 PDF download, and 1-click **Convert to Invoice**
- **Invoices** CRUD, sequential auto-numbering (`INV-2026-0001`), A4 preview modal, and crisp vector **Download Invoice PDF**
- **Payment Receipts** ledger recording full or partial payments (Bank Transfer, DuitNow, Online Banking, Cash, Card, Cheque), auto-issuing sequential receipt numbers (`RCP-2026-0001`), auto-updating invoice paid/balance/status via Postgres triggers, and downloadable **Receipt PDF**
- **Simple Reporting** by year or all-time with revenue chart, payment method breakdown, client summary, **Export CSV**, and **Download Report PDF**
- **User Management & Company Settings** with Admin / Staff / Viewer roles, pending team invitations with shareable registration links, active/inactive toggles, SSM/bank/prefix settings printed directly on PDFs

## Environment Variables

Copy `.env.example` to `.env.local` and supply your Supabase project credentials:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Database schema migrations live in `supabase/migrations/`.
