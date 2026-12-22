-- ============================================================
-- Z-POINT: điểm danh hàng ngày + gói auto điểm danh 10.000₫/năm.
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- Thưởng: thứ 2 đến thứ 7 nhận 1, chủ nhật nhận 2 (giống src/lib/zpoint.ts).
-- ============================================================

-- 1. Bảng điểm danh: mỗi ngày 1 dòng cho mỗi user.
create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checkin_date date not null,
  streak integer not null default 1,
  reward bigint not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

create index if not exists daily_checkins_user_idx
  on public.daily_checkins (user_id, checkin_date desc);

alter table public.daily_checkins enable row level security;

drop policy if exists "checkin_select_own" on public.daily_checkins;
create policy "checkin_select_own" on public.daily_checkins
  for select to authenticated
  using (auth.uid() = user_id);

-- Không cho insert/update/delete trực tiếp: chỉ các hàm bên dưới được ghi.

-- 2. Cột lưu hạn của gói auto điểm danh và trạng thái tự động gia hạn.
alter table public.profiles
  add column if not exists auto_checkin_until timestamptz;

alter table public.profiles
  add column if not exists auto_checkin_renew boolean not null default false;

-- 2b. Cột lưu hạn gói VIP 1 tháng (10.000₫) và trạng thái tự động gia hạn.
--     Gói VIP bao gồm gói auto điểm danh và cộng thêm 0.5 Ƶ mỗi lần nhận thưởng.
alter table public.profiles
  add column if not exists vip_until timestamptz;

alter table public.profiles
  add column if not exists vip_renew boolean not null default false;

-- reward lưu được số lẻ 0.5 (VIP cộng thêm).
alter table public.daily_checkins
  alter column reward type numeric(4,1) using coalesce(reward, 0)::numeric(4,1);

-- 3. Điểm danh hôm nay (bấm tay).
create or replace function public.claim_daily_checkin()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _now_vn timestamp := (now() at time zone 'Asia/Ho_Chi_Minh');
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _last date;
  _streak integer;
  _reward numeric(4,1);
  _is_vip boolean;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  if exists (
    select 1 from public.daily_checkins
     where user_id = _uid and checkin_date = _today
  ) then
    return jsonb_build_object('ok', false, 'already', true);
  end if;

  select max(checkin_date) into _last
    from public.daily_checkins where user_id = _uid;

  if _last = _today - 1 then
    select streak into _streak
      from public.daily_checkins
     where user_id = _uid and checkin_date = _last;
    _streak := coalesce(_streak, 0) + 1;
  else
    _streak := 1;
  end if;

  -- Chủ nhật nhận 2 điểm, các ngày khác nhận 1 điểm. Gói VIP cộng thêm 0.5 Ƶ.
  select coalesce(vip_until > now(), false) into _is_vip from public.profiles where id = _uid;
  _reward := (case when extract(isodow from _now_vn) = 7 then 2 else 1 end)::numeric(4,1)
           + case when _is_vip then 0.5 else 0 end;

  insert into public.daily_checkins (user_id, checkin_date, streak, reward)
  values (_uid, _today, _streak, _reward)
  on conflict (user_id, checkin_date) do nothing;

  -- Đã có người khác điểm danh cùng lúc thì không cộng điểm lần 2.
  if not found then
    return jsonb_build_object('ok', false, 'already', true);
  end if;

  update public.profiles
     set z_point = coalesce(z_point, 0) + _reward
   where id = _uid;

  insert into public.transactions (user_id, type, amount, description, status)
  values (_uid, 'checkin', 0, 'Điểm danh hàng ngày: +' || _reward || ' Z-Point', 'completed');

  return jsonb_build_object('ok', true, 'already', false, 'reward', _reward, 'streak', _streak);
end
$function$;

revoke all on function public.claim_daily_checkin() from public, anon;
grant execute on function public.claim_daily_checkin() to authenticated;

-- 4. Mua gói auto điểm danh: trừ 10.000₫ trong ví, cộng 1 năm.
create or replace function public.buy_auto_checkin()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _price bigint := 10000;
  _balance bigint;
  _until timestamptz;
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _now_vn timestamp := (now() at time zone 'Asia/Ho_Chi_Minh');
  _last date;
  _streak integer;
  _reward numeric(4,1);
  _is_vip boolean;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  -- Đã mua năm đầu thì khóa mua tiếp trên server, không chỉ khóa ở giao diện.
  if exists (
    select 1 from public.profiles
     where id = _uid and auto_checkin_until > now()
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_active');
  end if;

  select coalesce(balance, 0) into _balance
    from public.profiles where id = _uid
    for update;

  if _balance < _price then
    return jsonb_build_object('ok', false, 'error', 'not_enough_balance');
  end if;

  update public.profiles
     set balance = balance - _price,
         auto_checkin_until = greatest(coalesce(auto_checkin_until, now()), now()) + interval '1 year'
   where id = _uid
   returning auto_checkin_until into _until;

  insert into public.transactions (user_id, type, amount, description, status)
  values (_uid, 'auto_checkin', -_price, 'Đăng ký gói auto điểm danh 1 năm', 'completed');

  -- Mua xong điểm danh luôn hôm nay, không phải chờ tới ngày mai.
  if not exists (
    select 1 from public.daily_checkins
     where user_id = _uid and checkin_date = _today
  ) then
    select max(checkin_date) into _last
      from public.daily_checkins where user_id = _uid;
    if _last = _today - 1 then
      select streak into _streak
        from public.daily_checkins
       where user_id = _uid and checkin_date = _last;
      _streak := coalesce(_streak, 0) + 1;
    else
      _streak := 1;
    end if;
    select coalesce(vip_until > now(), false) into _is_vip from public.profiles where id = _uid;
    _reward := (case when extract(isodow from _now_vn) = 7 then 2 else 1 end)::numeric(4,1)
             + case when _is_vip then 0.5 else 0 end;
    insert into public.daily_checkins (user_id, checkin_date, streak, reward)
    values (_uid, _today, _streak, _reward)
    on conflict (user_id, checkin_date) do nothing;
    if found then
      update public.profiles
         set z_point = coalesce(z_point, 0) + _reward
       where id = _uid;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'until', _until);
end
$function$;

revoke all on function public.buy_auto_checkin() from public, anon;
grant execute on function public.buy_auto_checkin() to authenticated;

-- 4b. Bật/tắt tự động gia hạn (user không sửa trực tiếp bảng profiles).
create or replace function public.set_auto_checkin_renew(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _enabled boolean := coalesce(p_enabled, false);
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  if not exists (
    select 1 from public.profiles
     where id = _uid and auto_checkin_until > now()
  ) then
    return jsonb_build_object('ok', false, 'error', 'package_not_active');
  end if;

  update public.profiles
     set auto_checkin_renew = _enabled
   where id = _uid;

  return jsonb_build_object('ok', true, 'renew', _enabled);
end
$function$;

revoke all on function public.set_auto_checkin_renew(boolean) from public, anon;
grant execute on function public.set_auto_checkin_renew(boolean) to authenticated;

-- 4c. Mua gói VIP 1 tháng: 10.000₫, bao gồm gói auto điểm danh và +0.5 Ƶ mỗi lần nhận thưởng.
create or replace function public.buy_vip_checkin()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _price bigint := 10000;
  _balance bigint;
  _until timestamptz;
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _now_vn timestamp := (now() at time zone 'Asia/Ho_Chi_Minh');
  _last date;
  _streak integer;
  _reward numeric(4,1);
  _auto_active boolean;
  _refund bigint := 0;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  if exists (
    select 1 from public.profiles
     where id = _uid and vip_until > now()
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_active');
  end if;

  select coalesce(auto_checkin_until > now(), false) into _auto_active
    from public.profiles where id = _uid;

  if _auto_active then
    _refund := 10000;
  end if;

  select coalesce(balance, 0) into _balance
    from public.profiles where id = _uid
    for update;

  if _balance < _price then
    return jsonb_build_object('ok', false, 'error', 'not_enough_balance');
  end if;

  update public.profiles
     set balance = balance - _price + _refund,
         vip_until = greatest(coalesce(vip_until, now()), now()) + interval '1 month',
         auto_checkin_until = case when _auto_active then null else auto_checkin_until end,
         auto_checkin_renew = case when _auto_active then false else auto_checkin_renew end
   where id = _uid
   returning vip_until into _until;

  insert into public.transactions (user_id, type, amount, description, status)
  values (_uid, 'vip_checkin', -_price, 'Đăng ký gói VIP 1 tháng (gồm auto điểm danh)', 'completed');

  if _refund > 0 then
    insert into public.transactions (user_id, type, amount, description, status)
    values (_uid, 'refund', _refund, 'Hủy gói auto điểm danh khi đăng ký VIP, hoàn ' || _refund || 'đ', 'completed');
  end if;

  -- Mua xong điểm danh luôn hôm nay, không phải chờ tới ngày mai.
  if not exists (
    select 1 from public.daily_checkins
     where user_id = _uid and checkin_date = _today
  ) then
    select max(checkin_date) into _last
      from public.daily_checkins where user_id = _uid;
    if _last = _today - 1 then
      select streak into _streak
        from public.daily_checkins
       where user_id = _uid and checkin_date = _last;
      _streak := coalesce(_streak, 0) + 1;
    else
      _streak := 1;
    end if;
    _reward := (case when extract(isodow from _now_vn) = 7 then 2 else 1 end)::numeric(4,1) + 0.5;
    insert into public.daily_checkins (user_id, checkin_date, streak, reward)
    values (_uid, _today, _streak, _reward)
    on conflict (user_id, checkin_date) do nothing;
    if found then
      update public.profiles
         set z_point = coalesce(z_point, 0) + _reward
       where id = _uid;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'until', _until, 'refund', _refund);
end
$function$;

revoke all on function public.buy_vip_checkin() from public, anon;
grant execute on function public.buy_vip_checkin() to authenticated;

-- 4d. Bật/tắt tự động gia hạn gói VIP.
create or replace function public.set_vip_renew(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _enabled boolean := coalesce(p_enabled, false);
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  if not exists (
    select 1 from public.profiles
     where id = _uid and vip_until > now()
  ) then
    return jsonb_build_object('ok', false, 'error', 'package_not_active');
  end if;

  update public.profiles
     set vip_renew = _enabled
   where id = _uid;

  return jsonb_build_object('ok', true, 'renew', _enabled);
end
$function$;

revoke all on function public.set_vip_renew(boolean) from public, anon;
grant execute on function public.set_vip_renew(boolean) to authenticated;

-- 5. Điểm danh tự động cho các user còn hạn gói.
--    Đồng thời gia hạn gói hết hạn nếu user đã bật auto_checkin_renew.
create or replace function public.run_auto_checkins()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _now_vn timestamp := (now() at time zone 'Asia/Ho_Chi_Minh');
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _base_reward bigint := case when extract(isodow from _now_vn) = 7 then 2 else 1 end;
  _reward numeric(4,1);
  _price bigint := 10000;
  _uid uuid;
  _count integer := 0;
  _last date;
  _streak integer;
begin
  -- Gia hạn các gói đã hết hạn mà user đã bật tự động gia hạn.
  for _uid in
    select id from public.profiles
     where auto_checkin_renew is true
       and auto_checkin_until is not null
       and auto_checkin_until <= now()
  loop
    if exists (
      select 1 from public.profiles
       where id = _uid and coalesce(balance, 0) >= _price
    ) then
      update public.profiles
         set balance = balance - _price,
             auto_checkin_until = now() + interval '1 year'
       where id = _uid;

      insert into public.transactions (user_id, type, amount, description, status)
      values (_uid, 'auto_checkin', -_price, 'Tự động gia hạn gói auto điểm danh 1 năm', 'completed');
    else
      -- Không đủ tiền: tắt tự động gia hạn để không thử trừ tiền lặp lại mỗi ngày.
      update public.profiles
         set auto_checkin_renew = false
       where id = _uid;
    end if;
  end loop;

  for _uid in
    select id from public.profiles
     where (auto_checkin_until is not null and auto_checkin_until > now())
        or (vip_until is not null and vip_until > now())
  loop
    if not exists (
      select 1 from public.daily_checkins
       where user_id = _uid and checkin_date = _today
    ) then
      select max(checkin_date) into _last
        from public.daily_checkins where user_id = _uid;
      if _last = _today - 1 then
        select streak into _streak
          from public.daily_checkins
         where user_id = _uid and checkin_date = _last;
        _streak := coalesce(_streak, 0) + 1;
      else
        _streak := 1;
      end if;
      _reward := _base_reward::numeric(4,1) + case when exists (select 1 from public.profiles where id = _uid and vip_until > now()) then 0.5 else 0 end;
      insert into public.daily_checkins (user_id, checkin_date, streak, reward)
      values (_uid, _today, _streak, _reward)
      on conflict (user_id, checkin_date) do nothing;

      if not found then
        continue;
      end if;

      update public.profiles
         set z_point = coalesce(z_point, 0) + _reward
       where id = _uid;

      insert into public.transactions (user_id, type, amount, description, status)
      values (_uid, 'checkin', 0, 'Điểm danh tự động: +' || _reward || ' Z-Point', 'completed');

      _count := _count + 1;
    end if;
  end loop;

  return _count;
end
$function$;

-- Chỉ cron chạy hàm này, không cho user gọi.
revoke all on function public.run_auto_checkins() from public, anon, authenticated;

-- 5b. Tự điểm danh cho chính user đang đăng nhập.
--     Web gọi hàm này mỗi khi mở trang Z-Point: cộng điểm cho hôm nay và bù
--     các ngày đã lỡ trong hạn gói (tối đa 366 ngày gần nhất), kể cả khi
--     chưa bật được pg_cron. Không cộng trùng ngày đã điểm danh.
create or replace function public.run_my_auto_checkin()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _auto_until timestamptz;
  _vip_until timestamptz;
  _until timestamptz;
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _start date;
  _last date;
  _streak integer := 0;
  _d date;
  _reward numeric(4,1);
  _total numeric(14,2) := 0;
  _count integer := 0;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  select auto_checkin_until, vip_until into _auto_until, _vip_until
    from public.profiles where id = _uid
    for update;

  if (_auto_until is null or _auto_until <= now()) and (_vip_until is null or _vip_until <= now()) then
    return jsonb_build_object('ok', false, 'error', 'not_active', 'claimed', 0, 'reward', 0);
  end if;

  _until := greatest(coalesce(_auto_until, _vip_until), coalesce(_vip_until, _auto_until));

  -- Chỉ bù trong thời hạn gói hiện tại và sau ngày điểm danh gần nhất.
  _start := _today;
  if _auto_until is not null and _auto_until > now() then
    _start := least(_start, ((_auto_until - interval '1 year') at time zone 'Asia/Ho_Chi_Minh')::date);
  end if;
  if _vip_until is not null and _vip_until > now() then
    _start := least(_start, ((_vip_until - interval '1 month') at time zone 'Asia/Ho_Chi_Minh')::date);
  end if;
  select max(checkin_date) into _last
    from public.daily_checkins where user_id = _uid;
  if _last is not null and _last + 1 > _start then
    _start := _last + 1;
  end if;
  if _start < _today - 366 then
    _start := _today - 366;
  end if;

  if _last = _start - 1 then
    select streak into _streak
      from public.daily_checkins
     where user_id = _uid and checkin_date = _last;
    _streak := coalesce(_streak, 0);
  end if;

  _d := _start;
  while _d <= _today loop
    if not exists (
      select 1 from public.daily_checkins
       where user_id = _uid and checkin_date = _d
    ) then
      if _last = _d - 1 then
        _streak := _streak + 1;
      else
        _streak := 1;
      end if;
      _reward := (case when extract(isodow from (_d::timestamp)) = 7 then 2 else 1 end)::numeric(4,1)
               + case when _vip_until is not null and _vip_until > (_d::timestamp at time zone 'Asia/Ho_Chi_Minh') then 0.5 else 0 end;
      insert into public.daily_checkins (user_id, checkin_date, streak, reward)
      values (_uid, _d, _streak, _reward)
      on conflict (user_id, checkin_date) do nothing;
      if found then
        _total := _total + _reward;
        _count := _count + 1;
        _last := _d;
      end if;
    else
      _last := _d;
    end if;
    _d := _d + 1;
  end loop;

  if _total > 0 then
    update public.profiles
       set z_point = coalesce(z_point, 0) + _total
     where id = _uid;

    insert into public.transactions (user_id, type, amount, description, status)
    values (_uid, 'checkin', 0, 'Điểm danh tự động: +' || _total || ' Z-Point', 'completed');
  end if;

  return jsonb_build_object('ok', true, 'claimed', _count, 'reward', _total, 'streak', _streak);
end
$function$;

revoke all on function public.run_my_auto_checkin() from public, anon;
grant execute on function public.run_my_auto_checkin() to authenticated;

-- 6. Đặt lịch chạy 00:05 giờ Việt Nam (17:05 UTC) mỗi ngày.
--    Nếu project chưa có pg_cron thì bỏ qua, chạy lại sau khi bật pg_cron.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'auto-checkin-daily') then
      perform cron.unschedule('auto-checkin-daily');
    end if;
    perform cron.schedule('auto-checkin-daily', '5 17 * * *', 'select public.run_auto_checkins();');
  else
    raise notice 'Chua co pg_cron: bat pg_cron roi chay lai phan 6.';
  end if;
exception when others then
  raise notice 'Bo qua pg_cron: %', sqlerrm;
end $$;
