-- ============================================================
-- ĐĂNG NHẬP FACEBOOK: tên hiển thị lấy từ Facebook/Google khi tạo profile
-- Chạy trong Supabase > SQL Editor (chạy lại được).
-- Hàm cũ không rõ có lấy display_name chưa. File này ghi đè bằng bản
-- lấy tên theo thứ tự: display_name (form đăng ký) > name > full_name,
-- cắt 40 ký tự, bỏ trống thì dùng phần trước dấu @ của email.
-- ============================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Người chơi'
  );

  insert into public.profiles (id, display_name)
  values (new.id, left(v_name, 40))
  on conflict (id) do nothing;

  return new;
end $function$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
