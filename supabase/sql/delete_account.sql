-- Xóa toàn bộ dữ liệu của tài khoản đang đăng nhập trên Supabase.
-- Chạy trong Supabase Dashboard > SQL Editor.

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Bạn chưa đăng nhập';
  end if;

  -- Dữ liệu của người dùng trong các bảng public
  delete from public.transactions where user_id = v_uid;
  delete from public.boosting_orders where user_id = v_uid;
  delete from public.robux_orders where user_id = v_uid;
  delete from public.card_recharges where user_id = v_uid;
  delete from public.game_plays where user_id = v_uid;
  delete from public.user_roles where user_id = v_uid;
  delete from public.profiles where id = v_uid;

  -- Xóa luôn tài khoản đăng nhập (email, mật khẩu, phiên đăng nhập)
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
