-- Consolidated migration snapshot for Is Invoicing (mirrors Supabase migrations:
-- core_tables, functions_triggers_and_rls, grants_and_rls, auto_doc_number_triggers)

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  registration_no text,
  address text,
  phone text,
  email text,
  website text,
  bank_name text,
  bank_account_no text,
  bank_account_name text,
  currency text not null default 'MYR',
  currency_symbol text not null default 'RM',
  default_tax_label text not null default 'SST',
  default_tax_rate numeric(5,2) not null default 0 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  payment_terms text not null default 'Payment is due within 14 days of invoice date. Please include the invoice number as your payment reference.',
  quotation_prefix text not null default 'QT',
  invoice_prefix text not null default 'INV',
  receipt_prefix text not null default 'RCP',
  next_quotation_seq integer not null default 1 check (next_quotation_seq >= 1),
  next_invoice_seq integer not null default 1 check (next_invoice_seq >= 1),
  next_receipt_seq integer not null default 1 check (next_receipt_seq >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role text not null default 'staff' check (role in ('admin', 'staff', 'viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_profiles_org on public.profiles(organization_id);
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create table public.user_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  full_name text not null,
  role text not null default 'staff' check (role in ('admin', 'staff', 'viewer')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_user_invites_org on public.user_invites(organization_id);
create index idx_user_invites_invited_by on public.user_invites(invited_by);
create unique index idx_user_invites_pending_email on public.user_invites(organization_id, lower(email)) where status = 'pending';

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  company_name text,
  email text,
  phone text,
  address text,
  registration_no text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_clients_org on public.clients(organization_id);
create index idx_clients_created_by on public.clients(created_by);
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function private.set_updated_at();

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  quotation_number text not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired', 'converted')),
  issue_date date not null default current_date,
  valid_until date,
  client_name text not null,
  client_company text,
  client_email text,
  client_phone text,
  client_address text,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  tax_label text not null default 'SST',
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  notes text,
  terms text,
  converted_invoice_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, quotation_number)
);
create index idx_quotations_org_date on public.quotations(organization_id, issue_date desc);
create index idx_quotations_client on public.quotations(client_id);
create index idx_quotations_created_by on public.quotations(created_by);
create trigger trg_quotations_updated_at
  before update on public.quotations
  for each row execute function private.set_updated_at();

create table public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  description text not null,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  line_total numeric(14,2) not null default 0 check (line_total >= 0),
  sort_order integer not null default 0
);
create index idx_quotation_items_org on public.quotation_items(organization_id);
create index idx_quotation_items_quotation on public.quotation_items(quotation_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  quotation_id uuid references public.quotations(id) on delete set null,
  invoice_number text not null,
  status text not null default 'unpaid' check (status in ('draft', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled')),
  issue_date date not null default current_date,
  due_date date,
  client_name text not null,
  client_company text,
  client_email text,
  client_phone text,
  client_address text,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  tax_label text not null default 'SST',
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  notes text,
  terms text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, invoice_number)
);
alter table public.quotations
  add constraint fk_quotations_converted_invoice
  foreign key (converted_invoice_id) references public.invoices(id) on delete set null;
create index idx_quotations_converted_invoice on public.quotations(converted_invoice_id);
create index idx_invoices_org_status_date on public.invoices(organization_id, status, issue_date desc);
create index idx_invoices_client on public.invoices(client_id);
create index idx_invoices_quotation on public.invoices(quotation_id);
create index idx_invoices_created_by on public.invoices(created_by);
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function private.set_updated_at();

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  line_total numeric(14,2) not null default 0 check (line_total >= 0),
  sort_order integer not null default 0
);
create index idx_invoice_items_org on public.invoice_items(organization_id);
create index idx_invoice_items_invoice on public.invoice_items(invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  receipt_number text not null,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null default 'Bank Transfer' check (payment_method in ('Bank Transfer', 'DuitNow', 'Cash', 'Card', 'Cheque', 'Online Banking', 'Other')),
  reference_no text,
  notes text,
  received_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, receipt_number)
);
create index idx_payments_org_date on public.payments(organization_id, payment_date desc);
create index idx_payments_invoice on public.payments(invoice_id);
create index idx_payments_received_by on public.payments(received_by);

-- Helper functions
create or replace function private.get_my_org_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select organization_id from public.profiles
  where id = (select auth.uid()) and is_active = true limit 1;
$$;

create or replace function private.is_my_org_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active = true and role = 'admin'
  );
$$;

create or replace function private.can_write_org()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active = true and role in ('admin', 'staff')
  );
$$;

revoke all on function private.get_my_org_id() from public, anon;
revoke all on function private.is_my_org_admin() from public, anon;
revoke all on function private.can_write_org() from public, anon;
grant execute on function private.get_my_org_id() to authenticated;
grant execute on function private.is_my_org_admin() to authenticated;
grant execute on function private.can_write_org() to authenticated;

-- Triggers for profile guards, user onboarding, payment recalculation, and auto-numbering
create or replace function private.guard_profile_updates()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.organization_id is distinct from old.organization_id then
      raise exception 'Cannot change organization membership';
    end if;
    if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
       and not private.is_my_org_admin() then
      raise exception 'Only admins can update roles or active status';
    end if;
    if new.id = (select auth.uid()) and new.is_active = false then
      raise exception 'You cannot deactivate your own account';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_guard_profile_updates
  before update on public.profiles
  for each row execute function private.guard_profile_updates();

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_invite record;
  v_org_id uuid;
  v_full_name text;
  v_company_name text;
begin
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', '')), '');
  v_company_name := nullif(trim(coalesce(new.raw_user_meta_data->>'company_name', '')), '');

  select id, organization_id, full_name, role into v_invite
  from public.user_invites
  where lower(email) = lower(new.email) and status = 'pending'
  order by created_at desc limit 1;

  if v_invite.id is not null then
    insert into public.profiles (id, organization_id, full_name, email, role, is_active)
    values (
      new.id, v_invite.organization_id,
      coalesce(v_full_name, v_invite.full_name, split_part(new.email, '@', 1)),
      lower(new.email), v_invite.role, true
    );
    update public.user_invites set status = 'accepted' where id = v_invite.id;
  else
    insert into public.organizations (name, email)
    values (
      coalesce(v_company_name, coalesce(v_full_name, split_part(new.email, '@', 1)) || ' Business'),
      lower(new.email)
    ) returning id into v_org_id;

    insert into public.profiles (id, organization_id, full_name, email, role, is_active)
    values (
      new.id, v_org_id,
      coalesce(v_full_name, split_part(new.email, '@', 1)),
      lower(new.email), 'admin', true
    );
  end if;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.allocate_doc_number(p_org_id uuid, p_type text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_prefix text;
  v_seq integer;
  v_year text;
begin
  v_year := to_char(current_date, 'YYYY');
  if p_type = 'quotation' then
    update public.organizations set next_quotation_seq = next_quotation_seq + 1
    where id = p_org_id returning quotation_prefix, next_quotation_seq - 1 into v_prefix, v_seq;
  elsif p_type = 'invoice' then
    update public.organizations set next_invoice_seq = next_invoice_seq + 1
    where id = p_org_id returning invoice_prefix, next_invoice_seq - 1 into v_prefix, v_seq;
  elsif p_type = 'receipt' then
    update public.organizations set next_receipt_seq = next_receipt_seq + 1
    where id = p_org_id returning receipt_prefix, next_receipt_seq - 1 into v_prefix, v_seq;
  else
    raise exception 'Invalid document type: %', p_type;
  end if;
  return upper(coalesce(nullif(trim(v_prefix), ''), 'DOC')) || '-' || v_year || '-' || lpad(v_seq::text, 4, '0');
end;
$$;
revoke all on function private.allocate_doc_number(uuid, text) from public, anon, authenticated;

create or replace function private.trg_assign_quotation_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.quotation_number is null or trim(new.quotation_number) = '' then
    new.quotation_number := private.allocate_doc_number(new.organization_id, 'quotation');
  end if;
  return new;
end;
$$;
revoke all on function private.trg_assign_quotation_number() from public, anon, authenticated;
create trigger trg_quotations_assign_number
  before insert on public.quotations
  for each row execute function private.trg_assign_quotation_number();

create or replace function private.trg_assign_invoice_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.invoice_number is null or trim(new.invoice_number) = '' then
    new.invoice_number := private.allocate_doc_number(new.organization_id, 'invoice');
  end if;
  return new;
end;
$$;
revoke all on function private.trg_assign_invoice_number() from public, anon, authenticated;
create trigger trg_invoices_assign_number
  before insert on public.invoices
  for each row execute function private.trg_assign_invoice_number();

create or replace function private.trg_assign_receipt_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.receipt_number is null or trim(new.receipt_number) = '' then
    new.receipt_number := private.allocate_doc_number(new.organization_id, 'receipt');
  end if;
  return new;
end;
$$;
revoke all on function private.trg_assign_receipt_number() from public, anon, authenticated;
create trigger trg_payments_assign_number
  before insert on public.payments
  for each row execute function private.trg_assign_receipt_number();

create or replace function private.recalc_invoice_payment(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_paid numeric(14,2);
  v_total numeric(14,2);
  v_status text;
  v_due date;
begin
  select total_amount, status, due_date into v_total, v_status, v_due
  from public.invoices where id = p_invoice_id;
  if not found then return; end if;

  select coalesce(sum(amount), 0) into v_paid
  from public.payments where invoice_id = p_invoice_id;

  update public.invoices set
    paid_amount = v_paid,
    status = case
      when v_status = 'cancelled' then 'cancelled'
      when v_total > 0 and v_paid >= v_total then 'paid'
      when v_paid > 0 then 'partial'
      when v_status in ('paid', 'partial') then
        case when v_due is not null and v_due < current_date then 'overdue' else 'unpaid' end
      else v_status
    end
  where id = p_invoice_id;
end;
$$;

create or replace function private.trg_payments_recalc()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalc_invoice_payment(old.invoice_id);
    return old;
  elsif tg_op = 'UPDATE' then
    if old.invoice_id is distinct from new.invoice_id then
      perform private.recalc_invoice_payment(old.invoice_id);
    end if;
    perform private.recalc_invoice_payment(new.invoice_id);
    return new;
  else
    perform private.recalc_invoice_payment(new.invoice_id);
    return new;
  end if;
end;
$$;
revoke all on function private.recalc_invoice_payment(uuid) from public, anon, authenticated;
revoke all on function private.trg_payments_recalc() from public, anon, authenticated;
create trigger trg_payments_after_change
  after insert or update or delete on public.payments
  for each row execute function private.trg_payments_recalc();

create or replace function private.trg_invoice_total_recalc()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.total_amount is distinct from old.total_amount and new.status <> 'cancelled' then
    if new.total_amount > 0 and new.paid_amount >= new.total_amount then
      new.status := 'paid';
    elsif new.paid_amount > 0 then
      new.status := 'partial';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.trg_invoice_total_recalc() from public, anon, authenticated;
create trigger trg_invoice_before_total_change
  before update on public.invoices
  for each row execute function private.trg_invoice_total_recalc();

create or replace function public.convert_quotation_to_invoice(
  p_quotation_id uuid, p_due_date date default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_q public.quotations%rowtype;
  v_inv_id uuid;
begin
  select * into v_q from public.quotations where id = p_quotation_id;
  if not found then raise exception 'Quotation not found or access denied'; end if;
  if v_q.converted_invoice_id is not null then return v_q.converted_invoice_id; end if;

  insert into public.invoices (
    organization_id, client_id, quotation_id, invoice_number, status,
    issue_date, due_date, client_name, client_company, client_email,
    client_phone, client_address, subtotal, discount_amount, tax_label,
    tax_rate, tax_amount, total_amount, paid_amount, notes, terms, created_by
  ) values (
    v_q.organization_id, v_q.client_id, v_q.id, '', 'unpaid',
    current_date, coalesce(p_due_date, current_date + 14),
    v_q.client_name, v_q.client_company, v_q.client_email,
    v_q.client_phone, v_q.client_address, v_q.subtotal, v_q.discount_amount,
    v_q.tax_label, v_q.tax_rate, v_q.tax_amount, v_q.total_amount, 0,
    v_q.notes, v_q.terms, (select auth.uid())
  ) returning id into v_inv_id;

  insert into public.invoice_items (
    organization_id, invoice_id, description, quantity, unit_price, line_total, sort_order
  )
  select v_q.organization_id, v_inv_id, description, quantity, unit_price, line_total, sort_order
  from public.quotation_items where quotation_id = v_q.id order by sort_order asc;

  update public.quotations set status = 'converted', converted_invoice_id = v_inv_id
  where id = v_q.id;
  return v_inv_id;
end;
$$;
revoke all on function public.convert_quotation_to_invoice(uuid, date) from public, anon;
grant execute on function public.convert_quotation_to_invoice(uuid, date) to authenticated;

-- Grants & RLS
grant usage on schema public to authenticated;
revoke all on public.organizations, public.profiles, public.user_invites, public.clients,
  public.quotations, public.quotation_items, public.invoices, public.invoice_items, public.payments
  from anon;

grant select, update on public.organizations to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_invites to authenticated;
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert, update, delete on public.quotations to authenticated;
grant select, insert, update, delete on public.quotation_items to authenticated;
grant select, insert, update, delete on public.invoices to authenticated;
grant select, insert, update, delete on public.invoice_items to authenticated;
grant select, insert, update, delete on public.payments to authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_invites enable row level security;
alter table public.clients enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;

create policy "orgs_select_member" on public.organizations
  for select to authenticated using (id = private.get_my_org_id());
create policy "orgs_update_admin" on public.organizations
  for update to authenticated
  using (id = private.get_my_org_id() and private.is_my_org_admin())
  with check (id = private.get_my_org_id() and private.is_my_org_admin());

create policy "profiles_select_org" on public.profiles
  for select to authenticated
  using (organization_id = private.get_my_org_id() or id = (select auth.uid()));
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (organization_id = private.get_my_org_id() and private.is_my_org_admin()))
  with check (id = (select auth.uid()) or (organization_id = private.get_my_org_id() and private.is_my_org_admin()));

create policy "invites_select_admin" on public.user_invites
  for select to authenticated using (organization_id = private.get_my_org_id() and private.is_my_org_admin());
create policy "invites_insert_admin" on public.user_invites
  for insert to authenticated with check (organization_id = private.get_my_org_id() and private.is_my_org_admin());
create policy "invites_update_admin" on public.user_invites
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.is_my_org_admin())
  with check (organization_id = private.get_my_org_id() and private.is_my_org_admin());
create policy "invites_delete_admin" on public.user_invites
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.is_my_org_admin());

create policy "clients_select_org" on public.clients
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "clients_insert_writer" on public.clients
  for insert to authenticated with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "clients_update_writer" on public.clients
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "clients_delete_writer" on public.clients
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());

create policy "quotations_select_org" on public.quotations
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "quotations_insert_writer" on public.quotations
  for insert to authenticated with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "quotations_update_writer" on public.quotations
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "quotations_delete_writer" on public.quotations
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());

create policy "quotation_items_select_org" on public.quotation_items
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "quotation_items_insert_writer" on public.quotation_items
  for insert to authenticated
  with check (
    organization_id = private.get_my_org_id() and private.can_write_org()
    and exists (select 1 from public.quotations q where q.id = quotation_id and q.organization_id = private.get_my_org_id())
  );
create policy "quotation_items_update_writer" on public.quotation_items
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "quotation_items_delete_writer" on public.quotation_items
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());

create policy "invoices_select_org" on public.invoices
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "invoices_insert_writer" on public.invoices
  for insert to authenticated with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "invoices_update_writer" on public.invoices
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "invoices_delete_writer" on public.invoices
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());

create policy "invoice_items_select_org" on public.invoice_items
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "invoice_items_insert_writer" on public.invoice_items
  for insert to authenticated
  with check (
    organization_id = private.get_my_org_id() and private.can_write_org()
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.organization_id = private.get_my_org_id())
  );
create policy "invoice_items_update_writer" on public.invoice_items
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "invoice_items_delete_writer" on public.invoice_items
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());

create policy "payments_select_org" on public.payments
  for select to authenticated using (organization_id = private.get_my_org_id());
create policy "payments_insert_writer" on public.payments
  for insert to authenticated
  with check (
    organization_id = private.get_my_org_id() and private.can_write_org()
    and exists (select 1 from public.invoices i where i.id = invoice_id and i.organization_id = private.get_my_org_id())
  );
create policy "payments_update_writer" on public.payments
  for update to authenticated
  using (organization_id = private.get_my_org_id() and private.can_write_org())
  with check (organization_id = private.get_my_org_id() and private.can_write_org());
create policy "payments_delete_writer" on public.payments
  for delete to authenticated using (organization_id = private.get_my_org_id() and private.can_write_org());
