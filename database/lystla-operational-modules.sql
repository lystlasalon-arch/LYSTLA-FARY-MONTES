-- Lyistla: módulos operativos de sillones, personal, caja e identidad visual.
-- Proyecto exclusivo: nwbkczxzgjsdwdnnizao.

create table if not exists public.lystla_staff (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 90),
  role text not null default 'Estilista' check (length(trim(role)) between 2 and 50),
  phone text not null default '',
  email text not null default '',
  notes text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lystla_chairs (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 60),
  location text not null default '',
  status text not null default 'disponible' check (status in ('disponible','mantenimiento','inactivo')),
  staff_id uuid references public.lystla_staff(id) on delete set null,
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.lystla_cash_sessions (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid not null references auth.users(id),
  closed_by uuid references auth.users(id),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_cash numeric(12,2) not null default 0 check (opening_cash >= 0),
  closing_cash numeric(12,2) check (closing_cash is null or closing_cash >= 0),
  status text not null default 'abierta' check (status in ('abierta','cerrada')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  check ((status='abierta' and closed_at is null and closing_cash is null) or (status='cerrada' and closed_at is not null and closing_cash is not null))
);
create unique index if not exists lystla_one_open_cash_session on public.lystla_cash_sessions ((status)) where status='abierta';
create table if not exists public.lystla_cash_movements (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.lystla_cash_sessions(id) on delete cascade,
  movement_type text not null check (movement_type in ('ingreso','egreso')),
  category text not null default 'General',
  description text not null check (length(trim(description)) between 2 and 180),
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'efectivo' check (payment_method in ('efectivo','tarjeta','transferencia','otro')),
  appointment_id uuid references public.lystla_appointments(id) on delete set null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists lystla_cash_movements_session_date_idx on public.lystla_cash_movements(session_id,created_at desc);
alter table public.lystla_appointments add column if not exists staff_id uuid references public.lystla_staff(id) on delete set null;
alter table public.lystla_appointments add column if not exists chair_id uuid references public.lystla_chairs(id) on delete set null;
alter table public.lystla_business_settings add column if not exists logo_url text not null default '';
alter table public.lystla_business_settings add column if not exists cover_url text not null default '';

alter table public.lystla_staff enable row level security;
alter table public.lystla_chairs enable row level security;
alter table public.lystla_cash_sessions enable row level security;
alter table public.lystla_cash_movements enable row level security;

drop policy if exists lystla_staff_admin_all on public.lystla_staff;
create policy lystla_staff_admin_all on public.lystla_staff for all to authenticated using (public.lystla_is_admin()) with check (public.lystla_is_admin());
drop policy if exists lystla_chairs_admin_all on public.lystla_chairs;
create policy lystla_chairs_admin_all on public.lystla_chairs for all to authenticated using (public.lystla_is_admin()) with check (public.lystla_is_admin());
drop policy if exists lystla_cash_sessions_admin_all on public.lystla_cash_sessions;
create policy lystla_cash_sessions_admin_all on public.lystla_cash_sessions for all to authenticated using (public.lystla_is_admin()) with check (public.lystla_is_admin());
drop policy if exists lystla_cash_movements_admin_all on public.lystla_cash_movements;
create policy lystla_cash_movements_admin_all on public.lystla_cash_movements for all to authenticated using (public.lystla_is_admin()) with check (public.lystla_is_admin());

grant select,insert,update,delete on public.lystla_staff to authenticated;
grant select,insert,update,delete on public.lystla_chairs to authenticated;
grant select,insert,update,delete on public.lystla_cash_sessions to authenticated;
grant select,insert,update,delete on public.lystla_cash_movements to authenticated;
revoke all on public.lystla_staff,public.lystla_chairs,public.lystla_cash_sessions,public.lystla_cash_movements from anon;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('lystla-branding','lystla-branding',true,10485760,array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists lystla_branding_public_read on storage.objects;
create policy lystla_branding_public_read on storage.objects for select to anon,authenticated using (bucket_id='lystla-branding');
drop policy if exists lystla_branding_admin_insert on storage.objects;
create policy lystla_branding_admin_insert on storage.objects for insert to authenticated with check (bucket_id='lystla-branding' and public.lystla_is_admin());
drop policy if exists lystla_branding_admin_update on storage.objects;
create policy lystla_branding_admin_update on storage.objects for update to authenticated using (bucket_id='lystla-branding' and public.lystla_is_admin()) with check (bucket_id='lystla-branding' and public.lystla_is_admin());
drop policy if exists lystla_branding_admin_delete on storage.objects;
create policy lystla_branding_admin_delete on storage.objects for delete to authenticated using (bucket_id='lystla-branding' and public.lystla_is_admin());

create or replace function public.lyistla_public_branding()
returns jsonb language sql stable security definer set search_path=''
as $function$
  select jsonb_build_object('logo_url',coalesce(logo_url,''),'cover_url',coalesce(cover_url,''))
  from public.lystla_business_settings where setting_key='main' limit 1;
$function$;
revoke all on function public.lyistla_public_branding() from public,anon,authenticated;
grant execute on function public.lyistla_public_branding() to anon,authenticated;
