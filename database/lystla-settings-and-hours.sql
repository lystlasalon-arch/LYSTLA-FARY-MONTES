-- Lyistla: configuración persistente del salón y horarios
-- Aplicado al proyecto Supabase nwbkczxzgjsdwdnnizao.
-- Este archivo documenta los cambios de base de datos asociados al panel v2.
-- Ejecutar solo en el proyecto Lyistla; no contiene cambios destructivos de datos.

create table if not exists public.lystla_business_settings (
  setting_key text primary key default 'main' check (setting_key = 'main'),
  phone text not null default '',
  reminders text not null default '12:00, 20:00',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

-- Los horarios se consultan desde la web pública y desde el panel autenticado.
-- RLS conserva el SELECT público de horarios y limita operaciones administrativas.
grant select on table public.lystla_business_hours to anon, authenticated;

-- Impide que una actualización administrativa omita los intervalos de 30 minutos.
do $
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.lystla_appointments'::regclass
      and conname = 'lystla_appointments_half_hour'
  ) then
    alter table public.lystla_appointments
      add constraint lystla_appointments_half_hour
      check (
        extract(minute from appointment_time)::integer % 30 = 0
        and extract(second from appointment_time) = 0
      );
  end if;
end
$;

alter table public.lystla_business_settings enable row level security;

drop policy if exists lystla_business_settings_admin_select on public.lystla_business_settings;
drop policy if exists lystla_business_settings_admin_insert on public.lystla_business_settings;
drop policy if exists lystla_business_settings_admin_update on public.lystla_business_settings;

create policy lystla_business_settings_admin_select
on public.lystla_business_settings
for select to authenticated
using (public.lystla_is_admin());

create policy lystla_business_settings_admin_insert
on public.lystla_business_settings
for insert to authenticated
with check (public.lystla_is_admin());

create policy lystla_business_settings_admin_update
on public.lystla_business_settings
for update to authenticated
using (public.lystla_is_admin())
with check (public.lystla_is_admin());

grant select, insert, update on public.lystla_business_settings to authenticated;
revoke all on public.lystla_business_settings from anon;

insert into public.lystla_business_settings (setting_key)
values ('main')
on conflict (setting_key) do nothing;

-- Solo permite que el propietario/administrador autenticado guarde ajustes.
-- Actualiza los días que ya están marcados como abiertos y conserva los cerrados.
create or replace function public.lystla_save_business_settings(
  p_phone text,
  p_open time without time zone,
  p_close time without time zone,
  p_reminders text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not public.lystla_is_admin() then
    raise exception 'No autorizado para modificar la configuración del salón';
  end if;

  if p_open is null or p_close is null or p_open >= p_close then
    raise exception 'El horario de apertura y cierre no es válido';
  end if;

  if length(coalesce(p_phone,'')) > 20
     or (coalesce(p_phone,'') <> '' and coalesce(p_phone,'') !~ '^[0-9+() -]{10,20}$') then
    raise exception 'El teléfono debe contener entre 10 y 20 caracteres válidos';
  end if;

  if length(coalesce(p_reminders,'')) > 120 then
    raise exception 'Los recordatorios exceden el límite permitido';
  end if;

  update public.lystla_business_hours
  set opening_time = p_open,
      closing_time = p_close,
      updated_at = now()
  where is_open = true;

  if not found then
    raise exception 'No hay días de atención abiertos configurados';
  end if;

  insert into public.lystla_business_settings
    (setting_key, phone, reminders, updated_at, updated_by)
  values
    ('main', coalesce(p_phone,''), coalesce(p_reminders,''), now(), auth.uid())
  on conflict (setting_key) do update
    set phone = excluded.phone,
        reminders = excluded.reminders,
        updated_at = now(),
        updated_by = auth.uid();
end;
$function$;

revoke all on function public.lystla_save_business_settings(text,time without time zone,time without time zone,text) from public, anon;
grant execute on function public.lystla_save_business_settings(text,time without time zone,time without time zone,text) to authenticated;

-- Expone únicamente el teléfono público de contacto, no la tabla de configuración.
create or replace function public.lyistla_public_whatsapp()
returns text
language sql
stable
security definer
set search_path to ''
as $function$
  select nullif(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), '')
  from public.lystla_business_settings
  where setting_key = 'main'
  limit 1;
$function$;

revoke all on function public.lyistla_public_whatsapp() from public;
grant execute on function public.lyistla_public_whatsapp() to anon, authenticated;

-- Disponibilidad pública basada en el horario real configurado por día.
create or replace function public.lyistla_available_slots(p_service_id uuid, p_date date)
returns text[]
language plpgsql
security definer
set search_path to ''
as $function$
declare
  dur integer;
  t time;
  slots text[] := array[]::text[];
  v_open time;
  v_close time;
  v_is_open boolean;
begin
  select duration into dur
  from public.lystla_services
  where id = p_service_id and active = true;

  if dur is null or dur < 1 or dur > 720 or p_date is null then
    return slots;
  end if;

  if p_date < (now() at time zone 'America/Mexico_City')::date
     or p_date > (now() at time zone 'America/Mexico_City')::date + 180 then
    return slots;
  end if;

  select is_open, opening_time, closing_time
  into v_is_open, v_open, v_close
  from public.lystla_business_hours
  where day_of_week = extract(dow from p_date)::integer;

  if not found or not v_is_open or v_open is null or v_close is null or v_open >= v_close then
    return slots;
  end if;

  t := v_open;
  while t + make_interval(mins => dur) <= v_close loop
    if (p_date > (now() at time zone 'America/Mexico_City')::date
        or t > (now() at time zone 'America/Mexico_City')::time)
      and not exists (
        select 1 from public.lystla_appointments a
        where a.appointment_date = p_date
          and a.status not in ('cancelada','cancelado','rechazada')
          and t < a.appointment_time + make_interval(mins => coalesce(a.duration_minutes,30))
          and t + make_interval(mins => dur) > a.appointment_time
      )
      and not exists (
        select 1 from public.lyistla_blocks b
        where b.block_date = p_date
          and t < b.end_time
          and t + make_interval(mins => dur) > b.start_time
      ) then
      slots := array_append(slots, to_char(t,'HH24:MI'));
    end if;
    t := t + interval '30 minutes';
  end loop;

  return slots;
end;
$function$;

-- Reserva pública: valida datos, horario y colisiones; el bloqueo por día serializa solicitudes.
create or replace function public.lyistla_book_appointment(
  p_service_id uuid,
  p_date date,
  p_time time without time zone,
  p_name text,
  p_phone text,
  p_notes text default '',
  p_special boolean default false
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  dur integer;
  appointment_id uuid;
  localdate date;
  v_current_time time;
  special_needed boolean;
  v_open time;
  v_close time;
  v_is_open boolean;
begin
  select duration into dur
  from public.lystla_services
  where id = p_service_id and active = true;

  if dur is null or dur < 1 or dur > 720 then
    raise exception 'Servicio no disponible o duración inválida';
  end if;

  if length(trim(coalesce(p_name,''))) < 5
     or length(trim(coalesce(p_name,''))) > 90
     or coalesce(p_phone,'') !~ '^[0-9]{10,15}$'
     or length(coalesce(p_notes,'')) > 300 then
    raise exception 'Datos del cliente inválidos';
  end if;

  localdate := (now() at time zone 'America/Mexico_City')::date;
  v_current_time := (now() at time zone 'America/Mexico_City')::time;

  if p_date is null or p_time is null
     or p_date < localdate or p_date > localdate + 180
     or (p_date = localdate and p_time <= v_current_time) then
    raise exception 'Fecha u hora inválida';
  end if;

  if extract(minute from p_time)::int % 30 <> 0
     or extract(second from p_time) <> 0 then
    raise exception 'Elige una hora en intervalos de 30 minutos';
  end if;

  select is_open, opening_time, closing_time
  into v_is_open, v_open, v_close
  from public.lystla_business_hours
  where day_of_week = extract(dow from p_date)::integer;

  if not found or v_open is null or v_close is null or v_open >= v_close then
    raise exception 'El horario del salón no está configurado para ese día';
  end if;

  special_needed := (not v_is_open)
    or p_time < v_open
    or p_time + make_interval(mins => dur) > v_close;

  if special_needed and not p_special then
    raise exception 'El horario especial requiere solicitud especial';
  end if;

  if not special_needed and p_special then
    raise exception 'Elige un horario especial fuera de la jornada';
  end if;

  if p_time + make_interval(mins => dur) > '23:59:59'::time then
    raise exception 'La cita no puede terminar al día siguiente';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_date::text), 87142);

  if exists (
    select 1 from public.lystla_appointments a
    where a.appointment_date = p_date
      and a.status not in ('cancelada','cancelado','rechazada')
      and p_time < a.appointment_time + make_interval(mins => coalesce(a.duration_minutes,30))
      and p_time + make_interval(mins => dur) > a.appointment_time
  ) or exists (
    select 1 from public.lyistla_blocks b
    where b.block_date = p_date
      and p_time < b.end_time
      and p_time + make_interval(mins => dur) > b.start_time
  ) then
    raise exception 'Ese horario ya está ocupado; selecciona otro';
  end if;

  insert into public.lystla_appointments
    (client_name,client_phone,service_id,appointment_date,appointment_time,duration_minutes,status,notes)
  values
    (trim(p_name),p_phone,p_service_id,p_date,p_time,dur,'pendiente',
     case when p_special then '[HORARIO ESPECIAL] ' else '' end || coalesce(p_notes,''))
  returning id into appointment_id;

  return appointment_id;
end;
$function$;

-- Permisos explícitos: el guard de administración solo se ejecuta con sesión.
revoke all on function public.lystla_is_admin() from public, anon, authenticated;
grant execute on function public.lystla_is_admin() to authenticated;

-- RPC públicas necesarias para consultar disponibilidad y crear reservaciones.
revoke all on function public.lyistla_available_slots(uuid,date) from public, anon, authenticated;
grant execute on function public.lyistla_available_slots(uuid,date) to anon, authenticated;

revoke all on function public.lyistla_book_appointment(uuid,date,time without time zone,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.lyistla_book_appointment(uuid,date,time without time zone,text,text,text,boolean) to anon, authenticated;

revoke all on function public.lyistla_public_whatsapp() from public, anon, authenticated;
grant execute on function public.lyistla_public_whatsapp() to anon, authenticated;
