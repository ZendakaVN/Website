-- Kiểm tra quyền đọc bảng thẻ. Chạy trong Supabase > SQL Editor (chỉ để xem).

-- 1. Bảng có bật RLS không?
select relname, relrowsecurity
  from pg_class
 where relname = 'card_recharges';

-- 2. Các policy đang có trên bảng thẻ
select policyname, cmd, roles, qual
  from pg_policies
 where tablename = 'card_recharges';

-- 3. User đã đăng nhập có quyền đọc bảng không?
select has_table_privilege('authenticated', 'public.card_recharges', 'SELECT') as can_select,
       has_table_privilege('authenticated', 'public.card_recharges', 'INSERT') as can_insert;

-- 4. Hàm đọc lịch sử thẻ đã có chưa?
select proname, prosecdef
  from pg_proc
 where proname in ('get_my_card_recharges', 'finalize_card_recharge');

-- 5. Đếm thẻ theo trạng thái
select status, count(*)
  from public.card_recharges
 group by status;
