import { db } from "@/lib/db";

// ============================================================================
// ZendakaVN — lớp dữ liệu VIP.
// Mọi quyền VIP đến từ RPC server (my_vip_status).
// localStorage chỉ lưu lựa chọn bật/tắt giao diện trên thiết bị.
// Nếu RPC lỗi, timeout hoặc dữ liệu không hợp lệ: coi như KHÔNG phải VIP.
// ============================================================================

/** Khóa localStorage chỉ lưu lựa chọn bật/tắt giao diện trên thiết bị. */
export const VIP_PREF_STORAGE_KEY = "zdk_vip_ui_enabled";

const VIP_RPC_TIMEOUT_MS = 8000;

export interface VipStatusResult {
  /** RPC gọi thành công hay không (false = lỗi/timeout/dữ liệu hỏng). */
  verified: boolean;
  /** Chỉ true khi server xác nhận vip_until > now() theo giờ server. */
  isVip: boolean;
  vipUntil: string | null;
  serverTime: string | null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("vip-rpc-timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function toTime(value: unknown): number {
  if (typeof value !== "string" || !value) return NaN;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : NaN;
}

/**
 * Hàm thuần đánh giá phản hồi my_vip_status. Fail closed:
 * chỉ trả isVip = true khi RPC thành công, is_vip === true và hạn VIP
 * còn hiệu lực so với giờ server do chính RPC trả về.
 */
export function evaluateVipStatus(rpcData: unknown): { isVip: boolean; vipUntil: string | null; serverTime: string | null } {
  if (!rpcData || typeof rpcData !== "object") {
    return { isVip: false, vipUntil: null, serverTime: null };
  }
  const data = rpcData as Record<string, unknown>;
  const untilMs = toTime(data.vip_until);
  const serverMs = toTime(data.server_time);
  const isVip =
    data.is_vip === true &&
    Number.isFinite(untilMs) &&
    Number.isFinite(serverMs) &&
    untilMs > serverMs;
  return {
    isVip,
    vipUntil: isVip ? (data.vip_until as string) : null,
    serverTime: Number.isFinite(serverMs) ? (data.server_time as string) : null,
  };
}

/** Gọi RPC my_vip_status. Mọi lỗi đều trả verified=false, isVip=false. */
export async function fetchVipStatus(): Promise<VipStatusResult> {
  const failed: VipStatusResult = { verified: false, isVip: false, vipUntil: null, serverTime: null };
  try {
    const res = await withTimeout(
      Promise.resolve((db.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>)("my_vip_status")),
      VIP_RPC_TIMEOUT_MS,
    );
    if (!res || res.error) return failed;
    const evaluated = evaluateVipStatus(res.data);
    return { verified: true, ...evaluated };
  } catch {
    return failed;
  }
}

/** Đọc lựa chọn bật/tắt giao diện trên thiết bị. Không phải bằng chứng VIP. */
export function readVipUiPref(): boolean {
  try {
    return localStorage.getItem(VIP_PREF_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Lưu lựa chọn bật/tắt giao diện trên thiết bị. */
export function writeVipUiPref(enabled: boolean): void {
  try {
    localStorage.setItem(VIP_PREF_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Trình duyệt chặn localStorage: chỉ mất lựa chọn trên thiết bị, không ảnh hưởng quyền VIP.
  }
}

/** Định dạng ngày hết hạn VIP theo giờ Việt Nam. */
export function formatVipDate(value?: string | null): string {
  if (!value) return "Không rõ";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Không rõ";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

