-- LuxeClean — estrutura do banco (Supabase / PostgreSQL)
-- Rode este arquivo no SQL Editor do Supabase uma única vez.

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  whatsapp text,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'GBP' check (currency in ('BRL','GBP','USD')),
  freq_type text not null check (freq_type in ('daily','every_x_days','weekly','biweekly','monthly_day')),
  freq_value int check (freq_value is null or freq_value between 1 and 365),
  first_due_date date not null,
  next_due_date date not null,
  color text not null default '#7c3aed',
  emoji text not null default '🙂',
  notes text,
  status text not null default 'active' check (status in ('active','paused')),
  auto_remind_client boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  due_date date not null,
  amount numeric(12,2) not null,
  currency text not null check (currency in ('BRL','GBP','USD')),
  status text not null default 'pending' check (status in ('pending','overdue','received','postponed')),
  received_at timestamptz,
  postponed_to date,
  source text not null default 'app' check (source in ('app','whatsapp')),
  created_at timestamptz not null default now()
);

create index if not exists payments_client_idx on public.payments(client_id);
create index if not exists payments_user_status_idx on public.payments(user_id, status);

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  timezone text not null default 'Europe/London',
  reminder_time text not null default '09:00',      -- lembrete da manhã (horário de Londres)
  reminder_time_pm text not null default '15:00',   -- lembrete da tarde (horário de Londres)
  default_currency text not null default 'GBP' check (default_currency in ('BRL','GBP','USD')),
  admin_whatsapp text,
  whatsapp_provider text not null default 'none' check (whatsapp_provider in ('none','meta','zapi','evolution')),
  dark_mode boolean not null default false
);

-- Segurança: cada administrador só vê e altera os próprios dados.
alter table public.clients enable row level security;
alter table public.payments enable row level security;
alter table public.settings enable row level security;

create policy "own clients" on public.clients for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own payments" on public.payments for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own settings" on public.settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Se a tabela settings já existia antes do 2º lembrete, rode também:
alter table public.settings add column if not exists reminder_time_pm text not null default '15:00';
