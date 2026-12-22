// Tải CSS giao diện VIP theo nhu cầu (dynamic import) để người dùng thường
// không phải tải thêm chunk CSS VIP. Chỉ gọi khi server đã xác nhận VIP
// và người dùng bật giao diện VIP.
let vipStylesPromise: Promise<unknown> | null = null;

export function loadVipStyles(): Promise<unknown> {
  if (!vipStylesPromise) {
    vipStylesPromise = import("./vip-all.css");
  }
  return vipStylesPromise;
}
