-- ============================================================
-- NẠP NGÂN HÀNG QUA PAYOS (Banking - Duyệt nhanh)
-- Chạy 1 lần trong Supabase > SQL Editor.
-- An toàn khi chạy lại (if not exists / create or replace).
-- ============================================================

-- ---------- 1. CỘT PAYOS CHO BẢNG pending_deposits ----------
alter table public.pending_deposits
  add column if not exists order_code bigint,
  add column if not exists description text,
  add column if not exists payment_link_id text,
  add column if not exists checkout_url text,
  add column if not exists qr_code text,
  add column if not exists bank_bin text,
  add column if not exists account_number text,
  add column if not exists account_name text,
  add column if not exists paid_at timestamptz,
  add column if not exists payos_reference text,
  add column if not exists api_response jsonb;

create unique index if not exists pending_deposits_order_code_key
  on public.pending_deposits (order_code)
  where order_code is not null;

create index if not exists pending_deposits_status_idx
  on public.pending_deposits (status, created_at desc);

-- ---------- 2. KHÓA GHI: phiếu do Edge Function (service_role) tạo ----------
-- Client chỉ được ĐỌC phiếu của mình để theo dõi trạng thái thanh toán.
drop policy if exists pd_insert_own on public.pending_deposits;
revoke insert, update, delete on public.pending_deposits from anon, authenticated;
grant select on public.pending_deposits to authenticated;

-- ---------- 3. HÀM CHỐT GIAO DỊCH (atomic, idempotent) ----------
-- Webhook PayOS gọi hàm này. Khóa dòng -> kiểm tra trạng thái -> cộng tiền -> đánh dấu.
-- Webhook bắn trùng không cộng tiền 2 lần.
create or replace function public.finalize_payos_deposit(
  _order_code bigint,
  _amount bigint,
  _reference text,
  _api jsonb
) returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row public.pending_deposits%rowtype;
  v_amount bigint := greatest(coalesce(_amount, 0), 0);
begin
  if _order_code is null then
    return 'bad_request';
  end if;

  select * into v_row
    from public.pending_deposits
   where order_code = _order_code
   for update;

  if not found then
    return 'not_found';
  end if;

  if v_row.status = 'approved' then
    return 'already_done';
  end if;

  if v_row.status = 'rejected' then
    return 'rejected';
  end if;

  -- Tiền nhận phải đủ số tiền đã tạo mã. Thiếu thì giữ phiếu chờ admin xử lý.
  if v_amount < v_row.amount then
    update public.pending_deposits
       set api_response = _api,
           updated_at = now()
     where id = v_row.id;
    return 'amount_mismatch';
  end if;

  update public.profiles
     set balance = balance + v_amount,
         total_deposited = total_deposited + v_amount
   where id = v_row.user_id;

  if not found then
    -- Không có profile: raise để webhook trả lỗi và PayOS gọi lại.
    raise exception 'profile not found for user %', v_row.user_id;
  end if;

  insert into public.transactions (user_id, type, amount, description, status)
  values (v_row.user_id, 'card_recharge', v_amount,
          'Nạp ngân hàng PayOS +' || v_amount || 'đ', 'completed');

  update public.pending_deposits
     set status = 'approved',
         paid_at = now(),
         payos_reference = nullif(_reference, ''),
         api_response = _api,
         updated_at = now()
   where id = v_row.id;

  return 'success';
end $function$;

revoke all on function public.finalize_payos_deposit(bigint, bigint, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_payos_deposit(bigint, bigint, text, jsonb)
  to service_role;

-- ---------- 4. BẬT THỜI GIAN THỰC ----------
do $$
begin
  alter publication supabase_realtime add table public.pending_deposits;
exception
  when duplicate_object then null;
end $$;
