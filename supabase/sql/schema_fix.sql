-- ============================================================
-- SHOP ZENDAKA - DỌN SCHEMA: bỏ phần dư, thêm phần thiếu, vá lỗ hổng
-- Chạy 1 lần trong Supabase > SQL Editor.
-- An toàn khi chạy lại (drop if exists / create or replace).
-- ============================================================

-- ---------- 1. BỎ HÀM DƯ (không dùng, ghi vào bảng không tồn tại) ----------
drop function if exists public.adjust_balance(uuid, bigint, text, text);
drop function if exists public.add_balance(uuid, bigint);
drop function if exists public.increment_balance(uuid, integer);
drop function if exists public.increment_balance(uuid, bigint);

-- ---------- 2. BẢNG pending_deposits (app có ghi, schema chưa có) ----------
create table if not exists public.pending_deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique,
  amount bigint not null check (amount >= 10000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pending_deposits_user_idx on public.pending_deposits(user_id, created_at desc);

alter table public.pending_deposits enable row level security;

drop policy if exists pd_insert_own on public.pending_deposits;
create policy pd_insert_own on public.pending_deposits
  for insert to authenticated with check (auth.uid() = user_id and status = 'pending');

drop policy if exists pd_select_own on public.pending_deposits;
create policy pd_select_own on public.pending_deposits
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists pd_admin_all on public.pending_deposits;
create policy pd_admin_all on public.pending_deposits
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role))
  with check (public.has_role(auth.uid(), 'admin'::app_role));

-- user không được tự sửa / xoá
revoke update, delete on public.pending_deposits from authenticated, anon;
grant select, insert on public.pending_deposits to authenticated;

drop trigger if exists trg_pending_deposits_updated_at on public.pending_deposits;
create trigger trg_pending_deposits_updated_at
  before update on public.pending_deposits
  for each row execute function public.touch_updated_at();

-- ---------- 3. THIẾU: trigger tạo profile khi đăng ký ----------
-- handle_new_user() có sẵn nhưng KHÔNG có trigger -> user mới không có profile.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 4. THIẾU: process_minigame_transaction (MiniGames đang gọi) ----------
create or replace function public.process_minigame_transaction(
  _game_type text,
  _bet_amount bigint,
  _reward_amount bigint,
  _outcome_text text
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _bet bigint := greatest(coalesce(_bet_amount, 0), 0);
  _reward bigint := greatest(coalesce(_reward_amount, 0), 0);
  _new bigint;
begin
  if _uid is null then raise exception 'not authenticated'; end if;
  if _bet < 1000 then raise exception 'invalid bet'; end if;
  -- chặn client tự khai thưởng quá cao
  if _reward > _bet * 3 then raise exception 'invalid reward'; end if;

  update public.profiles set balance = balance - _bet
   where id = _uid returning balance into _new;
  if _new < 0 then raise exception 'insufficient balance'; end if;

  if _reward > 0 then
    update public.profiles set balance = balance + _reward where id = _uid;
  end if;

  insert into public.transactions(user_id, type, amount, description, status)
  values (_uid, 'game_bet', -_bet, _game_type || ': ' || coalesce(_outcome_text, ''), 'completed');

  if _reward > 0 then
    insert into public.transactions(user_id, type, amount, description, status)
    values (_uid, 'game_win', _reward, _game_type || ' (thắng)', 'completed');
  end if;
end $function$;

revoke all on function public.process_minigame_transaction(text, bigint, bigint, text) from public, anon;
grant execute on function public.process_minigame_transaction(text, bigint, bigint, text) to authenticated;

-- ---------- 5. VÁ: adjust_balance không cho tự cộng tiền ----------
create or replace function public.adjust_balance(_delta bigint, _type text, _description text)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _new bigint;
  _is_admin boolean;
begin
  if _uid is null then raise exception 'not authenticated'; end if;
  if _type not in ('card_recharge','robux_purchase','game_bet','game_win','adjustment') then
    raise exception 'invalid type';
  end if;

  _is_admin := public.has_role(_uid, 'admin'::app_role);

  -- client chỉ được TRỪ tiền. Cộng tiền chỉ qua admin / webhook / RPC khác.
  if _delta > 0 and not _is_admin then
    raise exception 'không được tự cộng tiền';
  end if;

  update public.profiles
     set balance = balance + _delta,
         total_deposited = total_deposited
           + case when _type = 'card_recharge' then greatest(_delta, 0) else 0 end
   where id = _uid
  returning balance into _new;

  if _new is null then raise exception 'profile not found'; end if;
  if _new < 0 then raise exception 'insufficient balance'; end if;

  insert into public.transactions(user_id, type, amount, description)
  values (_uid, _type, _delta, _description);

  return _new;
end $function$;

revoke all on function public.adjust_balance(bigint, text, text) from public, anon;
grant execute on function public.adjust_balance(bigint, text, text) to authenticated;

-- ---------- 6. VÁ: process_giveaway_win phải là admin ----------
create or replace function public.process_giveaway_win(
  _winner_id uuid, _vnd_amount bigint, _robux_amount bigint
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
    values (_winner_id, 'giveaway_win', _vnd_amount, 'Thắng Giveaway (VNĐ)', 'completed');
  end if;

  if _robux_amount > 0 then
    update public.profiles
       set robux_balance = coalesce(robux_balance, 0) + _robux_amount
     where id = _winner_id;
    insert into public.transactions (user_id, type, amount, description, status)
    values (_winner_id, 'adjustment', 0, 'Thắng Giveaway: +' || _robux_amount || ' Robux', 'completed');
  end if;
end $function$;

revoke all on function public.process_giveaway_win(uuid, bigint, bigint) from public, anon;
grant execute on function public.process_giveaway_win(uuid, bigint, bigint) to authenticated;

-- ---------- 7. VÁ: withdraw_robux_balance thiếu search_path ----------
create or replace function public.withdraw_robux_balance(_amount bigint, _description text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _user_id uuid := auth.uid();
begin
  if _user_id is null then
    raise exception 'Bạn cần đăng nhập để thực hiện giao dịch này';
  end if;
  if _amount <= 0 then raise exception 'invalid amount'; end if;

  update public.profiles
     set robux_balance = robux_balance - _amount
   where id = _user_id and robux_balance >= _amount;

  if not found then
    raise exception 'Số dư Robux không đủ để thực hiện rút tiền';
  end if;

  insert into public.transactions (user_id, type, amount, description, status)
  values (_user_id, 'adjustment', 0, _description, 'completed');
end $function$;

revoke all on function public.withdraw_robux_balance(bigint, text) from public, anon;
grant execute on function public.withdraw_robux_balance(bigint, text) to authenticated;

-- ---------- 8. VÁ: xoá tài khoản phải xoá cả pending_deposits ----------
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Bạn chưa đăng nhập'; end if;

  delete from public.pending_deposits where user_id = v_uid;
  delete from public.transactions where user_id = v_uid;
  delete from public.boosting_orders where user_id = v_uid;
  delete from public.robux_orders where user_id = v_uid;
  delete from public.card_recharges where user_id = v_uid;
  delete from public.game_plays where user_id = v_uid;
  delete from public.user_roles where user_id = v_uid;
  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
end $function$;

-- ---------- 9. BỎ POLICY TRÙNG ----------
-- card_recharges: giữ cards_insert_own + cards_select_own
drop policy if exists "Users can insert their own recharges" on public.card_recharges;
drop policy if exists "Users can view own recharges" on public.card_recharges;
drop policy if exists "Users can view their own recharges" on public.card_recharges;

-- profiles: giữ profiles_update_own
drop policy if exists "profiles update own" on public.profiles;

-- ---------- 10. VÁ: chặn sửa cột tiền qua UPDATE profiles ----------
-- App chỉ ghi display_name và background_url. Các cột còn lại chỉ hàm server được ghi.
revoke update, insert on public.profiles from authenticated, anon;
grant update (display_name, background_url) on public.profiles to authenticated;
grant insert (id, display_name, background_url) on public.profiles to authenticated;

-- ---------- 11. VÁ: chặn tự tạo giao dịch nạp thẻ (fake top leaderboard) ----------
alter policy tx_insert_own on public.transactions
  with check (auth.uid() = user_id and type <> 'card_recharge');

-- ---------- 12. VÁ: chặn đọc số dư người khác ----------
-- Policy "SELECT true" làm lộ balance / robux_balance của mọi người.
-- Mỗi user chỉ đọc profile của mình.
-- Admin vẫn cần đọc danh sách user (poll cho giveaway):
--   - Admin.tsx load list bằng public_leaderboard view.
--   - .order("display_name") trên view: PostgREST chỉ cần cột hiển thị.
drop policy if exists profiles_leaderboard_public on public.profiles;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.has_role(auth.uid(), 'admin'::app_role));

-- ---------- 13. VIEW CÔNG KHAI an toàn cho leaderboard ----------
-- Chỉ lộ 4 cột: id, display_name, total_deposited, background_url.
-- Không lộ balance, robux_balance.
-- security_invoker = false: view chạy bằng quyền owner, bỏ qua RLS bảng profiles.
-- LƯU Ý: total_deposited vẫn lộ (đó là ý của leaderboard). Số dư hiện tại thì không lộ.
create or replace view public.public_leaderboard
with (security_invoker = false)
as
  select id, display_name, total_deposited, background_url
  from public.profiles;

grant select on public.public_leaderboard to anon, authenticated;

grant execute on function public.get_monthly_leaderboard() to anon, authenticated;
