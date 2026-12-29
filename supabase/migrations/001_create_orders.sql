-- Mystic Falls Cakery - Supabase Postgres Migration
-- Creates orders and webhook_events tables with strict constraints,
-- indexes, updated_at trigger, and Row Level Security (RLS).

create extension if not exists pgcrypto;

-- 1. Orders table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,

  customer_name text not null check (char_length(trim(customer_name)) between 2 and 120),
  customer_phone text not null check (char_length(trim(customer_phone)) between 10 and 20),
  customer_email text check (customer_email is null or char_length(trim(customer_email)) <= 254),
  delivery_address text not null check (char_length(trim(delivery_address)) between 10 and 500),

  items jsonb not null check (
    jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0
  ),

  currency text not null default 'INR' check (currency = 'INR'),
  subtotal_paise integer not null check (subtotal_paise >= 0),
  delivery_fee_paise integer not null check (delivery_fee_paise >= 0),
  total_paise integer not null check (
    total_paise > 0 and total_paise = subtotal_paise + delivery_fee_paise
  ),

  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null check (delivery_fee >= 0),
  total numeric(10, 2) not null check (
    total > 0 and total = subtotal + delivery_fee
  ),

  payment_method text not null check (payment_method in ('online', 'cod')),
  payment_status text not null check (
    payment_status in ('pending', 'paid', 'failed', 'cod_pending')
  ),
  order_status text not null check (
    order_status in (
      'pending_payment',
      'placed',
      'confirmed',
      'preparing',
      'out_for_delivery',
      'delivered',
      'cancelled'
    )
  ),

  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  paid_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint online_paid_requires_payment_id check (
    not (payment_method = 'online' and payment_status = 'paid' and razorpay_payment_id is null)
  ),
  constraint cod_cannot_be_online_pending check (
    not (payment_method = 'cod' and order_status = 'pending_payment')
  )
);

-- Indexes for customer lookups, admin queues, and webhook matching
create index if not exists orders_user_id_created_at_idx
  on public.orders (user_id, created_at desc);

create index if not exists orders_status_created_at_idx
  on public.orders (order_status, created_at desc);

create index if not exists orders_created_at_idx
  on public.orders (created_at desc);

-- 2. Webhook events table (for idempotent webhook handling)
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay',
  event_id text not null,
  event_type text not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  payload jsonb not null,
  processed_at timestamptz not null default now(),

  constraint webhook_events_provider_event_id_key unique (provider, event_id)
);

create index if not exists webhook_events_order_id_idx
  on public.webhook_events (razorpay_order_id);

-- 3. updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_set_updated_at on public.orders;
create trigger trg_orders_set_updated_at
  before update on public.orders
  for each row
  execute function public.set_updated_at();

-- 4. Row Level Security (RLS)
alter table public.orders enable row level security;
alter table public.webhook_events enable row level security;

-- Lock down direct mutations from client roles. All writes happen via the Express backend (service_role).
revoke insert, update, delete on table public.orders from anon, authenticated;
revoke all on table public.webhook_events from anon, authenticated;

-- Authenticated customers can read ONLY their own orders.
drop policy if exists "Customers can read own orders" on public.orders;
create policy "Customers can read own orders"
  on public.orders
  for select
  to authenticated
  using (auth.uid() = user_id);

-- No client policies on webhook_events (service_role bypasses RLS).
