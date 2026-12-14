-- Lystla: inventario de productos y movimientos trazables.
-- Aplicado al proyecto Supabase nwbkczxzgjsdwdnnizao.
-- Reejecutable: usa IF NOT EXISTS / CREATE OR REPLACE y reemplaza las políticas propias.

create table if not exists public.lystla_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.lystla_products(id) on delete restrict,
  movement_type text not null check (movement_type in ('entrada','salida','ajuste')),
  quantity integer not null check (quantity > 0),
  stock_before integer not null check (stock_before >= 0),
  stock_after integer not null check (stock_after >= 0),
  notes text not null default '',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists lystla_inventory_product_date_idx
  on public.lystla_inventory_movements(product_id, created_at desc);

create index if not exists lystla_inventory_date_idx
  on public.lystla_inventory_movements(created_at desc);

alter table public.lystla_inventory_movements enable row level security;

drop policy if exists lystla_inventory_admin_select on public.lystla_inventory_movements;
create policy lystla_inventory_admin_select
  on public.lystla_inventory_movements
  for select to authenticated
  using ((select public.lystla_is_admin()));

drop policy if exists lystla_inventory_admin_insert on public.lystla_inventory_movements;
create policy lystla_inventory_admin_insert
  on public.lystla_inventory_movements
  for insert to authenticated
  with check (
    (select public.lystla_is_admin())
    and created_by = (select auth.uid())
  );

grant select, insert on public.lystla_inventory_movements to authenticated;
revoke update, delete on public.lystla_inventory_movements from authenticated;
revoke all on public.lystla_inventory_movements from anon;

-- Los administradores pueden editar datos del producto, pero no modificar stock
-- directamente por REST: todo cambio de existencias debe pasar por el RPC auditado.
revoke update on table public.lystla_products from authenticated;
grant update (name, description, category, price, image_url, active, video_url, video_filter)
  on table public.lystla_products to authenticated;

create or replace function public.lystla_register_inventory_movement(
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_notes text default ''
)
returns table (
  movement_id uuid,
  product_id uuid,
  stock_before integer,
  stock_after integer
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_stock integer;
  v_after integer;
  v_movement_id uuid;
begin
  if auth.uid() is null or not public.lystla_is_admin() then
    raise exception 'No tienes permiso para modificar el inventario.';
  end if;

  if p_movement_type is null or p_movement_type not in ('entrada','salida','ajuste') then
    raise exception 'Tipo de movimiento no válido.';
  end if;

  if p_quantity is null or p_quantity < 0
     or (p_movement_type <> 'ajuste' and p_quantity = 0) then
    raise exception 'La cantidad debe ser válida y mayor que cero, excepto en ajustes.';
  end if;

  select p.stock
    into v_stock
    from public.lystla_products as p
   where p.id = p_product_id
   for update;

  if not found then
    raise exception 'El producto no existe.';
  end if;

  if p_movement_type = 'entrada' then
    v_after := v_stock + p_quantity;
  elsif p_movement_type = 'salida' then
    if p_quantity > v_stock then
      raise exception 'La salida supera las existencias disponibles (%).', v_stock;
    end if;
    v_after := v_stock - p_quantity;
  else
    v_after := p_quantity;
  end if;

  if v_after = v_stock then
    raise exception 'El inventario ya tiene esa cantidad; no hay cambios que registrar.';
  end if;

  update public.lystla_products
     set stock = v_after,
         updated_at = now()
   where id = p_product_id;

  insert into public.lystla_inventory_movements
    (product_id, movement_type, quantity, stock_before, stock_after, notes, created_by)
  values
    (p_product_id, p_movement_type,
     case when p_movement_type = 'ajuste' then abs(v_after - v_stock) else p_quantity end,
     v_stock, v_after, coalesce(trim(p_notes), ''), auth.uid())
  returning id into v_movement_id;

  return query select v_movement_id, p_product_id, v_stock, v_after;
end;
$function$;

revoke all on function public.lystla_register_inventory_movement(uuid,text,integer,text) from public, anon;
grant execute on function public.lystla_register_inventory_movement(uuid,text,integer,text) to authenticated;
