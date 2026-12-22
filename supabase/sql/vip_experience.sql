-- ============================================================================
-- ZENDAKAVN — VIP EXCLUSIVE EXPERIENCE
-- Xác thực quyền VIP ở server dựa trên profiles.vip_until.
-- Chạy file này trong Supabase SQL Editor (một lần) trước khi bật tính năng.
--
-- Nguyên tắc bảo mật:
--   * Mọi hàm dùng auth.uid() lấy từ JWT của Supabase, KHÔNG nhận user_id
--     hay cờ "is_vip" từ client.
--   * Client không được cấp quyền gọi hàm khi chưa đăng nhập (revoke anon).
--   * Chỉ trả dữ liệu VIP khi profiles.vip_until > now() tại thời điểm gọi.
-- ============================================================================

-- 1. Kiểm tra nhanh trạng thái VIP của chính người đang đăng nhập.
--    Dùng cho toàn site (bật/tắt giao diện VIP) và để hiển thị mục trong Cài đặt.
create or replace function public.my_vip_status()
returns jsonb
language sql
stable
security definer
set search_path = public
as $function$
  select coalesce(
    (
      select jsonb_build_object(
        'is_vip', (p.vip_until is not null and p.vip_until > now()),
        'vip_until', p.vip_until,
        'server_time', now()
      )
      from public.profiles p
      where p.id = auth.uid()
    ),
    jsonb_build_object(
      'is_vip', false,
      'vip_until', null,
      'server_time', now()
    )
  );
$function$;

revoke all on function public.my_vip_status() from public, anon;
grant execute on function public.my_vip_status() to authenticated;
