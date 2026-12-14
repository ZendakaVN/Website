-- ============================================================
-- NẠP THẺ THESIEURE (API 0 - chargingws/v2)
-- Chạy 1 lần trong Supabase > SQL Editor.
-- An toàn khi chạy lại (if not exists / create or replace).
-- ============================================================

-- ---------- 1. CỘT CÒN THIẾU ----------
alter table public.card_recharges
  add column if not exists request_id text,
  add column if not exists transaction_id text,
  add column if not exists failure_reason text,
  add column if not exists api_response jsonb,
  add column if not exists updated_at timestamptz not null default now();

-- Hai cột này do webhook điền, không phải client.
alter table public.card_recharges
  alter column credited_amount drop not null,
  alter column credited_amount set default 0,
  alter column discount_rate drop not null,
  alter column discount_rate set default 0;

-- Mỗi request_id chỉ có 1 bản ghi -> chặn gửi trùng.
create unique index if not exists card_recharges_request_id_key
  on public.card_recharges (request_id)
  where request_id is not null;

create index if not exists card_recharges_user_created_idx
  on public.card_recharges (user_id, created_at desc);

-- ---------- 2. KHÓA GHI: chỉ edge function (service_role) được ghi ----------
-- Client chỉ được ĐỌC thẻ của mình (policy thẻ của mình).
revoke insert, update, delete on public.card_recharges from anon, authenticated;
grant select on public.card_recharges to authenticated;

alter table public.card_recharges enable row level security;
drop policy if exists cards_select_own on public.card_recharges;
create policy cards_select_own on public.card_recharges
  for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists cards_insert_own on public.card_recharges;
drop policy if exists cards_update_own on public.card_recharges;
drop policy if exists cards_delete_own on public.card_recharges;

-- ---------- 3. HÀM CHỐT GIAO DỊCH (atomic, idempotent) ----------
-- Webhook gọi hàm này. Khóa dòng -> kiểm tra trạng thái -> cộng tiền -> đánh dấu.
-- Callback bắn trùng không cộng tiền 2 lần.
create or replace function public.finalize_card_recharge(
  _request_id text,
  _status integer,
  _amount bigint,
  _trans_id text,
  _reason text,
  _api jsonb
) returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row public.card_recharges%rowtype;
  v_amount bigint := greatest(coalesce(_amount, 0), 0);
  v_desc text;
begin
  if _request_id is null or length(_request_id) = 0 then
    return 'bad_request';
  end if;

  select * into v_row
    from public.card_recharges
   where request_id = _request_id
   for update;

  if not found then
    return 'not_found';
  end if;

  -- Đã cộng tiền rồi thì thôi (chống callback trùng).
  if v_row.status = 'success' then
    return 'already_done';
  end if;

  ---------------------------------------------------------------
  -- THÀNH CÔNG: status 1 = đúng mệnh giá, 2 = sai mệnh giá (dùng amount)
  ---------------------------------------------------------------
  if _status in (1, 2) then
    if v_amount <= 0 then
      update public.card_recharges
         set status = 'failed',
             failure_reason = 'Số tiền cổng trả về không hợp lệ',
             api_response = _api,
             updated_at = now()
       where id = v_row.id;
      return 'failed';
    end if;

    update public.profiles
       set balance = balance + v_amount,
           total_deposited = total_deposited + v_amount
     where id = v_row.user_id;

    if not found then
      -- Không có profile: raise để webhook trả lỗi và cổng gọi lại.
      raise exception 'profile not found for user %', v_row.user_id;
    end if;

    v_desc := case
      when _status = 2 then
        'Nạp thẻ ' || v_row.network || ' (sai mệnh giá) +' || v_amount || 'đ'
      else
        'Nạp thẻ ' || v_row.network || ' thành công +' || v_amount || 'đ'
    end;

    insert into public.transactions (user_id, type, amount, description, status)
    values (v_row.user_id, 'card_recharge', v_amount, v_desc, 'completed');

    update public.card_recharges
       set status = 'success',
           credited_amount = v_amount,
           transaction_id = nullif(_trans_id, ''),
           failure_reason = null,
           api_response = _api,
           updated_at = now()
     where id = v_row.id;

    return 'success';
  end if;

  ---------------------------------------------------------------
  -- ĐANG XỬ LÝ: status 99 -> giữ pending
  ---------------------------------------------------------------
  if _status = 99 then
    update public.card_recharges
       set status = 'pending',
           api_response = _api,
           updated_at = now()
     where id = v_row.id;
    return 'pending';
  end if;

  ---------------------------------------------------------------
  -- THẤT BẠI: 3, 4, 100..104
  ---------------------------------------------------------------
  update public.card_recharges
     set status = 'failed',
         failure_reason = coalesce(nullif(_reason, ''), 'Thẻ không hợp lệ (status ' || _status || ')'),
         api_response = _api,
         updated_at = now()
   where id = v_row.id;

  return 'failed';
end $function$;

-- Chỉ service_role (edge function) được gọi.
revoke all on function public.finalize_card_recharge(text, integer, bigint, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_card_recharge(text, integer, bigint, text, text, jsonb)
  to service_role;

-- ---------- 3b. HÀM ĐỌC LỊCH SỬ THẺ ----------
-- Trang lịch sử gọi hàm này. Hàm tự lọc theo auth.uid() nên không lộ thẻ người khác.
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

-- ---------- 4. BẬT THỜI GIAN THỰC ----------
-- Để web nhận ngay khi webhook đổi trạng thái thẻ (pending -> success/failed).
-- Chạy lại không bị lỗi trùng.
do $$
begin
  alter publication supabase_realtime add table public.card_recharges;
exception
  when duplicate_object then null;
end $$;
