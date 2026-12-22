-- ============================================================
-- Nạp gần đây: hiện danh sách cho cả khách chưa đăng nhập.
-- Chỉ trả tên đã che, số tiền nạp và thời gian. Không trả số dư.
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- ============================================================

create or replace function public.public_recent_card_recharges()
returns table (
  id uuid,
  amount bigint,
  created_at timestamptz,
  display_name text
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    t.id,
    t.amount,
    t.created_at,
    case
      when p.display_name is null or btrim(p.display_name) = '' then 'Người chơi ẩn danh'
      when position('@' in p.display_name) > 0
        then left(p.display_name, least(3, greatest(1, position('@' in p.display_name) - 1))) || '***'
      when char_length(p.display_name) > 4
        then left(p.display_name, greatest(2, floor(char_length(p.display_name) / 3)::int)) || '***' || right(p.display_name, 1)
      else p.display_name
    end as display_name
  from public.transactions t
  join public.profiles p on p.id = t.user_id
  where t.type = 'card_recharge'
    and t.status = 'completed'
  order by t.created_at desc
  limit 15;
$function$;

revoke all on function public.public_recent_card_recharges() from public;
grant execute on function public.public_recent_card_recharges() to anon, authenticated;
