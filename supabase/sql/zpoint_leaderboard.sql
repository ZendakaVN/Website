-- ============================================================
-- Z-POINT: bảng xếp hạng trong trang Z-Point.
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- Chỉ trả tên hiển thị, ảnh đại diện, số Ƶ và nhóm, không trả số dư ví.
--
-- Định nghĩa nhóm:
--   Auto = auto_checkin_until còn hạn.
--   VIP  = vip_until còn hạn.
--   Free = không còn hạn gói VIP và không còn hạn gói auto.
--
-- Bảng 1 (top):        10 người có Ƶ cao nhất toàn server, xếp Ƶ giảm dần.
-- Bảng 2 (free_first): hạng 1 là người Free có Ƶ cao nhất (không phải VIP/auto).
--   Các tài khoản còn lại chỉ hiện khi có Ƶ <= Ƶ của người Free đầu bảng,
--   kể cả Auto/VIP nếu họ có Ƶ bằng hoặc thấp hơn, xếp Ƶ giảm dần.
--   Auto/VIP có Ƶ cao hơn người Free đầu bảng thì không hiện ở bảng này.
--   Bảng luôn giữ tối đa 10 hàng: thiếu thì lấy tiếp Free có Ƶ thấp hơn
--   xuống cho đủ 10 người (nếu đủ người).
-- ============================================================

create or replace function public.public_zpoint_leaderboard()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  _top jsonb;
  _free_first jsonb;
  _leader_id uuid;
  _leader_z numeric(14,2) := 0;
begin
  -- Bảng 1: top 10 toàn server theo Ƶ giảm dần.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'display_name', display_name,
        'z_point', coalesce(z_point, 0),
        'background_url', background_url,
        'is_auto', is_auto,
        'is_vip', is_vip
      ) order by z_point desc, display_name asc
    ),
    '[]'::jsonb
  ) into _top
  from (
    select
      p.id,
      coalesce(nullif(btrim(p.display_name), ''), 'Người chơi ẩn danh') as display_name,
      coalesce(p.z_point, 0) as z_point,
      p.background_url,
      (p.auto_checkin_until is not null and p.auto_checkin_until > now()) as is_auto,
      (p.vip_until is not null and p.vip_until > now()) as is_vip
    from public.profiles p
    where coalesce(p.z_point, 0) > 0
    order by coalesce(p.z_point, 0) desc, p.display_name asc
    limit 10
  ) s;

  -- Người Free (không VIP, không auto) có Ƶ cao nhất làm hạng 1 của bảng 2.
  select p.id, coalesce(p.z_point, 0) into _leader_id, _leader_z
  from public.profiles p
  where coalesce(p.z_point, 0) > 0
    and (p.auto_checkin_until is null or p.auto_checkin_until <= now())
    and (p.vip_until is null or p.vip_until <= now())
  order by coalesce(p.z_point, 0) desc, p.display_name asc
  limit 1;

  -- Bảng 2: hạng 1 là người Free có Ƶ cao nhất.
  --   Hạng 2 đến 10: chỉ gồm tài khoản có Ƶ <= Ƶ của người đầu bảng
  --   (Auto/VIP cao hơn thì bị loại), xếp Ƶ giảm dần, lấy tối đa 9 người.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'display_name', display_name,
        'z_point', z_point,
        'background_url', background_url,
        'is_auto', is_auto,
        'is_vip', is_vip
      ) order by rn
    ),
    '[]'::jsonb
  ) into _free_first
  from (
    select
      r.id,
      r.display_name,
      r.z_point,
      r.background_url,
      r.is_auto,
      r.is_vip,
      row_number() over (
        order by case when r.id = _leader_id then 0 else 1 end,
                 r.z_point desc,
                 r.display_name asc
      ) as rn
    from (
      select
        p.id,
        coalesce(nullif(btrim(p.display_name), ''), 'Người chơi ẩn danh') as display_name,
        coalesce(p.z_point, 0) as z_point,
        p.background_url,
        (p.auto_checkin_until is not null and p.auto_checkin_until > now()) as is_auto,
        (p.vip_until is not null and p.vip_until > now()) as is_vip
      from public.profiles p
      where coalesce(p.z_point, 0) > 0
        and (
          p.id = _leader_id
          or (
            -- Không phải người đầu bảng và Ƶ không vượt quá người đầu bảng.
            coalesce(p.z_point, 0) <= _leader_z
            and p.id <> _leader_id
          )
        )
    ) r
  ) o
  where o.rn <= 10;

  return jsonb_build_object('top', _top, 'free_first', _free_first);
end
$function$;

revoke all on function public.public_zpoint_leaderboard() from public;
grant execute on function public.public_zpoint_leaderboard() to anon, authenticated;
