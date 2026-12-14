-- Lyistla: protección del libro de caja.
-- Los movimientos son de solo lectura/alta para el administrador y no pueden alterarse ni borrarse.
-- No permite crear movimientos si la sesión de caja ya está cerrada.

drop policy if exists lystla_cash_movements_admin_all on public.lystla_cash_movements;
drop policy if exists lystla_cash_movements_admin_select on public.lystla_cash_movements;
drop policy if exists lystla_cash_movements_admin_insert on public.lystla_cash_movements;

create policy lystla_cash_movements_admin_select
on public.lystla_cash_movements
for select to authenticated
using (public.lystla_is_admin());

create policy lystla_cash_movements_admin_insert
on public.lystla_cash_movements
for insert to authenticated
with check (public.lystla_is_admin());

grant select, insert on public.lystla_cash_movements to authenticated;
revoke update, delete on public.lystla_cash_movements from authenticated;
revoke all on public.lystla_cash_movements from anon;

grant select, insert, update on public.lystla_cash_sessions to authenticated;
revoke delete on public.lystla_cash_sessions from authenticated;
revoke all on public.lystla_cash_sessions from anon;

create or replace function public.lystla_require_open_cash_session()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_status text;
begin
  select status into v_status
  from public.lystla_cash_sessions
  where id = new.session_id;

  if v_status is distinct from 'abierta' then
    raise exception 'No se pueden registrar movimientos en una caja cerrada o inexistente';
  end if;

  return new;
end;
$function$;

revoke all on function public.lystla_require_open_cash_session() from public, anon, authenticated;

drop trigger if exists lystla_cash_movement_open_session_guard on public.lystla_cash_movements;
create trigger lystla_cash_movement_open_session_guard
before insert or update of session_id
on public.lystla_cash_movements
for each row execute function public.lystla_require_open_cash_session();
