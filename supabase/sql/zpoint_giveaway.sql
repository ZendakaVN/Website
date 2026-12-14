-- ============================================================
-- Z-POINT: thay Robux trong Giveaway bằng Z-Point.
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- ============================================================

-- 1. Thêm cột z_point. Số Z-Point cũ = robux_balance trước đây, chép sang thẻ mới.
alter table public.profiles
  add column if not exists z_point bigint not null default 0;

update public.profiles
   set z_point = coalesce(robux_balance, 0)
 where coalesce(z_point, 0) = 0
   and coalesce(robux_balance, 0) <> 0;

-- 2. Hàm Giveaway mới: thưởng VND cộng vào balance, thưởng Z-Point cộng vào z_point.
--    (Cộng thêm vào robux_balance để web vẫn đọc đúng trước khi đổi hẳn.)
drop function if exists public.process_giveaway_win(uuid, bigint, bigint);

create function public.process_giveaway_win(
  _winner_id uuid, _vnd_amount bigint, _zpoint_amount bigint
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'forbidden';
  end if;

  if _vnd_amount > 0 then
    update public.profiles set balance = balance + _vnd_amount where id = _winner_id;
    insert into public.transactions (user_id, type, amount, description, status)
    values (_winner_id, 'giveaway_win', _vnd_amount, 'Thắng Giveaway (VND)', 'completed');
  end if;

  if _zpoint_amount > 0 then
    update public.profiles
       set z_point = coalesce(z_point, 0) + _zpoint_amount,
           robux_balance = coalesce(robux_balance, 0) + _zpoint_amount
     where id = _winner_id;
    insert into public.transactions (user_id, type, amount, description, status)
    values (_winner_id, 'adjustment', 0, 'Thắng Giveaway: +' || _zpoint_amount || ' Z-Point', 'completed');
  end if;
end $function$;

revoke all on function public.process_giveaway_win(uuid, bigint, bigint) from public, anon;
grant execute on function public.process_giveaway_win(uuid, bigint, bigint) to authenticated;

-- 3. Bỏ tính năng rút Robux từ Giveaway.
revoke all on function public.withdraw_robux_balance(bigint, text)
  from public, anon, authenticated;
