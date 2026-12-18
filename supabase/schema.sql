create extension if not exists pgcrypto;

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text,
  plate text not null,
  vehicle text not null,
  daily_target numeric(10, 2) not null default 0 check (daily_target >= 0),
  fitness_expiry date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.remittances (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  note text not null default 'Cash',
  paid_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  amount numeric(10, 2) not null check (amount > 0),
  note text not null,
  spent_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  screenshot_path text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected')),
  taxi_count integer not null default 1 check (taxi_count > 0),
  amount_fjd numeric(10, 2) not null default 20 check (amount_fjd = taxi_count * 20),
  payment_method text not null default 'My Cash' check (payment_method in ('My Cash', 'M-PAiSA')),
  activated_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.subscription_requests
  add column if not exists taxi_count integer not null default 1 check (taxi_count > 0),
  add column if not exists amount_fjd numeric(10, 2) not null default 20 check (amount_fjd = taxi_count * 20),
  add column if not exists payment_method text not null default 'My Cash' check (payment_method in ('My Cash', 'M-PAiSA')),
  add column if not exists activated_at timestamptz,
  add column if not exists expires_at timestamptz;

create or replace function public.set_subscription_activation_period()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    new.activated_at := now();
    new.expires_at := new.activated_at + interval '31 days';
  end if;
  return new;
end;
$$;

drop trigger if exists set_subscription_activation_period on public.subscription_requests;
create trigger set_subscription_activation_period
  before insert or update on public.subscription_requests
  for each row execute function public.set_subscription_activation_period();

alter table public.drivers enable row level security;
alter table public.remittances enable row level security;
alter table public.expenses enable row level security;
alter table public.subscription_requests enable row level security;

create policy "Owners manage their drivers" on public.drivers
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners manage their remittances" on public.remittances
  for all to authenticated using (owner_id = (select auth.uid())) with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.drivers where drivers.id = remittances.driver_id and drivers.owner_id = (select auth.uid())
    )
  );
create policy "Owners manage their expenses" on public.expenses
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Owners view their subscription requests" on public.subscription_requests
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owners submit subscription requests" on public.subscription_requests
  for insert to authenticated with check (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;

create policy "Owners upload their payment proof" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Owners view their payment proof" on storage.objects
  for select to authenticated using (
    bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
