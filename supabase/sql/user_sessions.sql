-- Danh sách thiết bị đang đăng nhập + đăng xuất 1 thiết bị (Supabase Auth).
-- Chạy toàn bộ file này trong Supabase Dashboard > SQL Editor.
-- Bắt buộc: nếu chưa chạy, trang Cài đặt sẽ báo "Không tải được danh sách thiết bị".

-- 1) Liệt kê các phiên đăng nhập của chính người đang gọi
create or replace function public.list_my_sessions()
returns table (
  id uuid,
  user_agent text,
  ip text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    s.id,
    s.user_agent,
    host(s.ip) as ip,
    s.created_at,
    s.updated_at
  from auth.sessions s
  where s.user_id = auth.uid()
  order by s.created_at desc;
$$;

-- 2) Đăng xuất tất cả thiết bị khác của chính người đang gọi (giữ thiết bị này).
-- Trang Cài đặt chỉ gọi hàm này sau khi OTP mẫu Magic Link đã đúng.
create or replace function public.revoke_other_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_session_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Bạn chưa đăng nhập';
  end if;

  -- Lấy phiên của thiết bị đang gọi từ access token (JWT)
  begin
    v_session_id := (
      select nullif(( (auth.jwt() ->> 'session_id') ), '')::uuid
    );
  exception when others then
    v_session_id := null;
  end;

  delete from auth.sessions s
  where s.user_id = auth.uid()
    and (v_session_id is null or s.id <> v_session_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.revoke_other_sessions() from public;
grant execute on function public.revoke_other_sessions() to authenticated;

-- 3) Đăng xuất (kick) 1 thiết bị của chính người đang gọi.
-- Trả về 1 nếu đã xóa, 0 nếu phiên không tồn tại hoặc không phải của người này.
create or replace function public.revoke_my_session(p_session_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Bạn chưa đăng nhập';
  end if;

  delete from auth.sessions s
  where s.id = p_session_id
    and s.user_id = auth.uid();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 4) Quyền: chỉ người đã đăng nhập được gọi
revoke all on function public.list_my_sessions() from public;
revoke all on function public.revoke_my_session(uuid) from public;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;
