-- ============================================================
-- SỬA QUYỀN ĐỌC LỊCH SỬ NẠP THẺ
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại an toàn.
-- Chỉ đụng bảng card_recharges. Không sửa dữ liệu thẻ.
-- ============================================================

-- 1. Bật RLS
alter table public.card_recharges enable row level security;

-- 2. Bỏ hết policy cũ trên bảng thẻ (có thể đang sai điều kiện)
do $$
declare p record;
begin
  for p in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'card_recharges'
  loop
    execute format('drop policy if exists %I on public.card_recharges', p.policyname);
  end loop;
end $$;

-- 3. Chỉ cho đọc thẻ của chính mình
create policy cards_select_own on public.card_recharges
  for select to authenticated
  using (auth.uid() = user_id);

-- 4. Quyền đọc, chặn ghi từ web
revoke insert, update, delete on public.card_recharges from anon, authenticated;
grant select on public.card_recharges to authenticated;

-- 5. Hàm đọc lịch sử thẻ (dùng khi policy vẫn không thông)
create or replace function public.get_my_card_recharges()
returns setof public.card_recharges
language sql
security definer
stable
set search_path to 'public'
as $function$
  select *
    from public.card_recharges
   where user_id = auth.uid()
   order by created_at desc;
$function$;

revoke all on function public.get_my_card_recharges() from public, anon;
grant execute on function public.get_my_card_recharges() to authenticated;

-- 6. Xem lại kết quả
select policyname, cmd, roles, qual
  from pg_policies
 where tablename = 'card_recharges';
