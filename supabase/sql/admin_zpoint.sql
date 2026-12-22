-- ============================================================
-- Z-POINT: trang Admin xem và hủy Z-Point của một user.
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- Cần chạy daily_checkin.sql trước (cột auto_checkin_until, auto_checkin_renew).
-- ============================================================

-- 1. Xem chi tiết Z-Point: điểm hiện có, hạn gói auto, tự động gia hạn, giao dịch.
create or replace function public.admin_zpoint_detail(_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _z_point numeric(14,2);
  _until timestamptz;
  _renew boolean;
  _vip_until timestamptz;
  _vip_renew boolean;
  _tx jsonb;
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  select coalesce(z_point, 0),
         auto_checkin_until,
         coalesce(auto_checkin_renew, false),
         vip_until,
         coalesce(vip_renew, false)
    into _z_point, _until, _renew, _vip_until, _vip_renew
    from public.profiles
   where id = _user_id;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', t.id,
               'type', t.type,
               'amount', t.amount,
               'description', t.description,
               'created_at', t.created_at
             ) order by t.created_at desc
           ),
           '[]'::jsonb
         )
    into _tx
    from (
      select id, type, amount, description, created_at
        from public.transactions
       where user_id = _user_id
         and (type in ('checkin', 'auto_checkin')
              or description ilike '%z-point%')
       order by created_at desc
       limit 30
    ) t;

  return jsonb_build_object(
    'z_point', _z_point,
    'auto_checkin_until', _until,
    'auto_checkin_renew', _renew,
    'vip_until', _vip_until,
    'vip_renew', _vip_renew,
    'transactions', _tx
  );
end
$function$;

revoke all on function public.admin_zpoint_detail(uuid) from public, anon;
grant execute on function public.admin_zpoint_detail(uuid) to authenticated;

-- 2. Hủy gói Z-Point của user và hoàn tiền vào ví (0 đến 10.000₫).
create or replace function public.admin_cancel_zpoint(_user_id uuid, _refund bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _refund_amount bigint := coalesce(_refund, 0);
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  if _refund_amount < 0 or _refund_amount > 10000 then
    return jsonb_build_object('ok', false, 'error', 'refund_out_of_range');
  end if;

  update public.profiles
     set auto_checkin_until = null,
         auto_checkin_renew = false
   where id = _user_id;

  if _refund_amount > 0 then
    update public.profiles
       set balance = coalesce(balance, 0) + _refund_amount
     where id = _user_id;

    insert into public.transactions (user_id, type, amount, description, status)
    values (_user_id, 'refund', _refund_amount,
            'Hủy gói Z-Point, hoàn ' || _refund_amount || 'đ vào ví', 'completed');
  else
    insert into public.transactions (user_id, type, amount, description, status)
    values (_user_id, 'refund', 0, 'Hủy gói Z-Point (không hoàn tiền)', 'completed');
  end if;

  return jsonb_build_object('ok', true, 'refund', _refund_amount);
end
$function$;

revoke all on function public.admin_cancel_zpoint(uuid, bigint) from public, anon;
grant execute on function public.admin_cancel_zpoint(uuid, bigint) to authenticated;
