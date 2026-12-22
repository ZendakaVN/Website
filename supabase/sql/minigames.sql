-- ============================================================
-- Z-POINT: 4 mini game kiếm Z-Point trong trang Z-Point.
--   sokoban  - Sokoban Đẩy hộp (xếp hạng: thời gian phá đảo, thấp hơn tốt hơn)
--   2048     - 2048 Ghép số   (xếp hạng: điểm cao nhất)
--   memory   - Memory Sequence Nhớ chuỗi (xếp hạng: cấp cao nhất)
--   block    - Block Puzzle Xếp khối (xếp hạng: điểm cao nhất)
-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại được.
-- Cần chạy sau daily_checkin.sql (có z_point, auto_checkin_until).
--
-- Giới hạn: chơi không giới hạn số lượt mỗi ngày, chỉ giới hạn số lần
-- nhận Z-Point tối đa 3 lần/ngày (tính chung cả 4 game),
-- reset lúc 00:00 giờ Việt Nam. Chỉ lượt có reward > 0 mới tính là
-- đã nhận thưởng: lượt 0 điểm không tốn lần nhận nào, chơi lại được.
--
-- Thưởng mỗi lượt (0.5 đến 1.5 Z-Point):
--   Mọi lượt chơi hợp lệ đều nhận tối thiểu 0.5 Z-Point khi kết thúc.
--   sokoban: thời gian phá đảo <= 45 giây: 1.5z | <= 90 giây: 1z | lâu hơn: 0.5z
--   2048:    >= 5500 điểm: 1.5z | >= 2500: 1z | còn lại: 0.5z
--   memory:  cấp >= 8: 1.5z | >= 6: 1z | còn lại: 0.5z
--   block:   >= 450 điểm: 1.5z | >= 250: 1z | còn lại: 0.5z
-- Lượt quá ngắn (< 10 giây) hoặc điểm bất thường nhận 0 Z-Point và không tính là đã nhận thưởng.
-- ============================================================

-- 1. Cho z_point lưu số lẻ (bước 0.5). Trước đây là bigint.
alter table public.profiles
  alter column z_point type numeric(14,2) using coalesce(z_point, 0)::numeric(14,2);

-- 2. Bảng lượt chơi mini game.
create table if not exists public.minigame_plays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('sokoban', '2048', 'memory', 'block')),
  played_on date not null,
  score integer,
  duration_ms integer,
  reward numeric(4,1) not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists minigame_plays_user_day_idx
  on public.minigame_plays (user_id, played_on);
create index if not exists minigame_plays_game_idx
  on public.minigame_plays (game, score);

alter table public.minigame_plays enable row level security;
-- Không tạo policy: chỉ các hàm security definer bên dưới được đọc/ghi.

-- 3. Bắt đầu 1 lượt chơi. Không giới hạn số lượt chơi mỗi ngày.
--    Trả play_id để nộp kết quả và số lần nhận thưởng còn lại hôm nay.
create or replace function public.start_minigame(p_game text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _limit integer := 3;
  _used integer;
  _id uuid;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  if p_game is null or p_game not in ('sokoban', '2048', 'memory', 'block') then
    return jsonb_build_object('ok', false, 'error', 'invalid_game');
  end if;

  -- Đếm số lần đã nhận thưởng hôm nay (chỉ lượt có reward > 0).
  select count(*) filter (where reward > 0) into _used
    from public.minigame_plays
   where user_id = _uid
     and played_on = _today
     and finished_at is not null;

  insert into public.minigame_plays (user_id, game, played_on)
  values (_uid, p_game, _today)
  returning id into _id;

  return jsonb_build_object(
    'ok', true, 'play_id', _id,
    'used', _used, 'limit', _limit, 'remaining', greatest(_limit - _used, 0)
  );
end
$function$;

revoke all on function public.start_minigame(text) from public, anon;
grant execute on function public.start_minigame(text) to authenticated;

-- 4. Nộp kết quả 1 lượt chơi: tính thưởng, cộng Z-Point, ghi lịch sử.
--    sokoban: thời gian tính trên server từ lúc bắt đầu lượt (không tin số client gửi).
--    Các game tính điểm: cần chơi ít nhất 10 giây mới có thưởng.
create or replace function public.finish_minigame(
  p_play_id uuid,
  p_score integer default 0,
  p_duration_ms integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _row public.minigame_plays%rowtype;
  _elapsed_ms integer;
  _award numeric(4,1) := 0;
  _score integer := greatest(coalesce(p_score, 0), 0);
  _dur integer := greatest(coalesce(p_duration_ms, 0), 0);
  _used integer;
  _remaining integer;
  _expected numeric(4,1) := 0;
  _is_vip boolean;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  select * into _row
    from public.minigame_plays
   where id = p_play_id
   for update;

  if not found or _row.user_id <> _uid then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if _row.finished_at is not null then
    select count(*) filter (where reward > 0) into _used
      from public.minigame_plays
     where user_id = _uid and played_on = _today and finished_at is not null;
    return jsonb_build_object(
      'ok', false, 'error', 'already_finished',
      'reward', _row.reward, 'score', _row.score,
      'used', _used, 'limit', 3, 'remaining', greatest(3 - _used, 0)
    );
  end if;

  select coalesce(vip_until > now(), false) into _is_vip from public.profiles where id = _uid;

  if _row.game = 'sokoban' then
    -- Thời gian phá đảo tính từ lúc mở màn chơi.
    _elapsed_ms := greatest(0, (extract(epoch from (now() - _row.created_at)) * 1000)::integer);
    _score := _elapsed_ms;
    _dur := _elapsed_ms;
    if _elapsed_ms <= 45000 then
      _award := 1.5;
    elsif _elapsed_ms <= 90000 then
      _award := 1.0;
    else
      _award := 0.5;
    end if;
  else
    if _dur < 10000 or _score > 1000000 then
      _award := 0;
    elsif _row.game = '2048' then
      if _score >= 5500 then
        _award := 1.5;
      elsif _score >= 2500 then
        _award := 1.0;
      elsif _score >= 1000 then
        _award := 0.5;
      end if;
    elsif _row.game = 'memory' then
      if _score >= 8 then
        _award := 1.5;
      elsif _score >= 6 then
        _award := 1.0;
      elsif _score >= 4 then
        _award := 0.5;
      end if;
    elsif _row.game = 'block' then
      if _score >= 450 then
        _award := 1.5;
      elsif _score >= 250 then
        _award := 1.0;
      end if;
    end if;
    -- Mọi lượt chơi hợp lệ (đủ 10 giây, điểm hợp lệ) nhận tối thiểu 0.5 Ƶ khi chơi xong.
    if _award = 0 and _dur >= 10000 and _score <= 1000000 then
      _award := 0.5;
    end if;
  end if;

  -- Gói VIP cộng thêm 0.5 Ƶ mỗi lượt nhận thưởng.
  if _is_vip and _award > 0 then
    _award := _award + 0.5;
  end if;

  -- Khóa theo user: nộp 2 lượt cùng lúc không vượt quá 3 lần nhận thưởng.
  perform pg_advisory_xact_lock(hashtext('minigame:' || _uid::text));

  -- Chỉ đếm lượt có reward > 0: lượt 0 điểm không tốn lần nhận.
  select count(*) filter (where reward > 0) into _used
    from public.minigame_plays
   where user_id = _uid and played_on = _today and finished_at is not null;

  update public.minigame_plays
     set score = _score,
         duration_ms = _dur,
         reward = 0,
         finished_at = now()
   where id = _row.id;

  -- Chỉ cộng điểm khi hôm nay chưa nhận đủ 3 lần; ngược lại vẫn ghi
  -- thành tích lên bảng xếp hạng nhưng không cộng Z-Point.
  _expected := _award;
  if _award > 0 and _used < 3 then
    update public.profiles
       set z_point = coalesce(z_point, 0) + _award
     where id = _uid;

    update public.minigame_plays
       set reward = _award
     where id = _row.id;

    insert into public.transactions (user_id, type, amount, description, status)
    values (_uid, 'minigame', 0,
            'Mini game ' || _row.game || ': +' || _award || ' Z-Point', 'completed');
    _used := _used + 1;
  elsif _award > 0 then
    _award := 0;
  end if;
  _remaining := greatest(3 - _used, 0);

  return jsonb_build_object(
    'ok', true, 'reward', _award, 'expected_reward', _expected, 'score', _score,
    'used', _used, 'limit', 3, 'remaining', _remaining
  );
end
$function$;

revoke all on function public.finish_minigame(uuid, integer, integer) from public, anon;
grant execute on function public.finish_minigame(uuid, integer, integer) to authenticated;

-- 5. Tình trạng nhận thưởng hôm nay của chính user.
--    used/remaining tính theo số lần đã nhận Z-Point (reward > 0), tối đa 3/ngày.
--    Chơi không giới hạn: plays vẫn liệt kê mọi lượt đã nộp hôm nay.
create or replace function public.my_minigame_status()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  _uid uuid := auth.uid();
  _today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  _used integer;
  _plays jsonb;
begin
  if _uid is null then
    raise exception 'not logged in';
  end if;

  select count(*) filter (where reward > 0) into _used
    from public.minigame_plays
   where user_id = _uid and played_on = _today and finished_at is not null;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'game', game,
               'score', score,
               'reward', reward,
               'finished', finished_at is not null
             ) order by created_at desc
           ),
           '[]'::jsonb
         )
    into _plays
    from public.minigame_plays
   where user_id = _uid and played_on = _today;

  return jsonb_build_object(
    'used', _used,
    'limit', 3,
    'remaining', greatest(3 - _used, 0),
    'plays', _plays
  );
end
$function$;

revoke all on function public.my_minigame_status() from public, anon;
grant execute on function public.my_minigame_status() to authenticated;

-- 6. Bảng xếp hạng từng game: top 10, mỗi user lấy kết quả tốt nhất.
--    sokoban: thời gian (ms) thấp nhất; các game khác: điểm cao nhất.
--    Chỉ trả tên hiển thị, ảnh đại diện, kết quả, nhóm và id đánh dấu chính mình.
create or replace function public.public_minigame_leaderboard(p_game text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  _asc boolean := (p_game = 'sokoban');
  _rows jsonb;
begin
  if p_game is null or p_game not in ('sokoban', '2048', 'memory', 'block') then
    return '[]'::jsonb;
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', id,
               'display_name', display_name,
               'background_url', background_url,
               'score', score,
               'is_auto', is_auto,
               'is_vip', is_vip
             ) order by rn
           ),
           '[]'::jsonb
         )
    into _rows
    from (
      select row_number() over (
               order by case when _asc then b.score end asc nulls last,
                        case when not _asc then b.score end desc nulls last,
                        b.display_name asc
             ) as rn,
             b.*
        from (
          select distinct on (m.user_id)
                 m.user_id as id,
                 coalesce(nullif(btrim(p.display_name), ''), 'Người chơi ẩn danh') as display_name,
                 p.background_url,
                 m.score,
                 (p.auto_checkin_until is not null and p.auto_checkin_until > now()) as is_auto,
                 (p.vip_until is not null and p.vip_until > now()) as is_vip
            from public.minigame_plays m
            join public.profiles p on p.id = m.user_id
           where m.game = p_game
             and m.finished_at is not null
             and m.score is not null
             and m.score > 0
           order by m.user_id,
                    case when _asc then m.score end asc,
                    case when not _asc then m.score end desc
        ) b
    ) r
   where r.rn <= 10;

  return _rows;
end
$function$;

revoke all on function public.public_minigame_leaderboard(text) from public;
grant execute on function public.public_minigame_leaderboard(text) to anon, authenticated;
