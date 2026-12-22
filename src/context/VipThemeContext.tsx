import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { fetchVipStatus, readVipUiPref, writeVipUiPref } from "@/lib/vip";
import { loadVipStyles } from "@/styles/loadVipStyles";

// ============================================================================
// ZendakaVN — điều khiển giao diện VIP toàn site.
//
// * Quyền VIP: chỉ đến từ RPC server my_vip_status (fail closed).
// * localStorage: chỉ lưu lựa chọn bật/tắt của người dùng trên thiết bị.
// * #vip: chỉ là dấu hiệu trên URL, được đồng bộ khi giao diện VIP đang bật.
//   Không bao giờ dùng #vip hay localStorage để quyết định quyền VIP.
// * Theme Sáng/Tối dùng chung với giao diện thường qua ThemeContext (class light/dark trên <html>).
// ============================================================================

export const VIP_HASH = "#vip";

interface VipThemeCtx {
  /** Đang kiểm tra trạng thái VIP với server. */
  checking: boolean;
  /** RPC server trả lời hợp lệ (không phải lỗi mạng/RPC). */
  verified: boolean;
  /** Server xác nhận tài khoản đang là VIP còn hạn. */
  isVip: boolean;
  vipUntil: string | null;
  /** Lựa chọn bật/tắt giao diện trên thiết bị. */
  enabled: boolean;
  /** Giao diện VIP đang thực sự áp dụng (isVip && enabled). */
  active: boolean;
  setEnabled: (next: boolean) => void;
  /** Gọi lại server để kiểm tra trạng thái VIP. */
  refresh: () => Promise<void>;
}

const Ctx = createContext<VipThemeCtx | undefined>(undefined);

export function VipThemeProvider({ children }: { children: ReactNode }) {
  const { user, profile, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [verified, setVerified] = useState(false);
  const [isVip, setIsVip] = useState(false);
  const [vipUntil, setVipUntil] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [enabled, setEnabledState] = useState<boolean>(() => readVipUiPref());

  const seqRef = useRef(0);
  const uid = user?.id ?? null;

  const runCheck = useCallback(
    async (clearFirst: boolean) => {
      const seq = ++seqRef.current;
      if (!uid) {
        setVerified(false);
        setIsVip(false);
        setVipUntil(null);
        setChecking(false);
        return;
      }
      if (clearFirst) {
        // Đổi tài khoản: xóa trạng thái VIP cũ ngay, không để rò rỉ giữa 2 tài khoản.
        setVerified(false);
        setIsVip(false);
        setVipUntil(null);
      }
      setChecking(true);
      const res = await fetchVipStatus();
      if (seq !== seqRef.current) return; // Kết quả cũ, bỏ qua.
      const ok = res.verified && res.isVip;
      setVerified(res.verified);
      setIsVip(ok);
      setVipUntil(ok ? res.vipUntil : null);
      setChecking(false);
    },
    [uid],
  );

  // Kiểm tra khi tài khoản đổi hoặc mới vào trang.
  const lastUidRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastUidRef.current === uid) return;
    const changed = lastUidRef.current !== undefined;
    lastUidRef.current = uid;
    void runCheck(changed);
  }, [uid, runCheck]);

  // Khi hồ sơ realtime đổi vip_until (mua VIP / hết hạn / admin sửa), kiểm tra lại với server.
  // Giá trị này chỉ là tín hiệu kích hoạt, không dùng làm bằng chứng quyền VIP.
  const vipSignal = profile?.vip_until ?? null;
  const lastSignalRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastSignalRef.current === undefined) {
      lastSignalRef.current = vipSignal;
      return;
    }
    if (lastSignalRef.current === vipSignal) return;
    lastSignalRef.current = vipSignal;
    if (!uid) return;
    void runCheck(false);
  }, [vipSignal, uid, runCheck]);

  // Quay lại tab sau một thời gian dài: kiểm tra lại để VIP hết hạn được gỡ giao diện.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (document.visibilityState === "visible" && hiddenAt && Date.now() - hiddenAt > 60_000) {
        hiddenAt = 0;
        void runCheck(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [runCheck]);

  // Hẹn giờ kiểm tra lại tại thời điểm VIP hết hạn để giao diện tắt đúng lúc.
  useEffect(() => {
    if (!isVip || !vipUntil) return;
    const untilMs = Date.parse(vipUntil);
    if (!Number.isFinite(untilMs)) return;
    const delay = Math.min(Math.max(untilMs - Date.now() + 500, 1000), 2_147_480_000);
    const timer = window.setTimeout(() => {
      void runCheck(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isVip, vipUntil, runCheck]);

  const rawActive = isVip && enabled;
  // Chỉ bật giao diện VIP sau khi CSS VIP đã tải xong để không nháy giao diện thiếu style.
  const [vipStylesState, setVipStylesState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  useEffect(() => {
    if (!rawActive) {
      setVipStylesState("idle");
      return;
    }
    let cancelled = false;
    setVipStylesState("loading");
    void loadVipStyles()
      .then(() => {
        if (!cancelled) setVipStylesState("ready");
      })
      .catch(() => {
        if (!cancelled) setVipStylesState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [rawActive]);

  const active = rawActive && vipStylesState === "ready";

  // Gắn/gỡ class vip-active lên <html>. Không đụng tới class light/dark hay localStorage.theme.
  useEffect(() => {
    const root = document.documentElement;
    if (active) root.classList.add("vip-active");
    else root.classList.remove("vip-active");
  }, [active]);

  // Dọn class khi provider bị gỡ (đăng xuất khỏi ứng dụng, tải lại...).
  useEffect(() => {
    return () => {
      document.documentElement.classList.remove("vip-active");
    };
  }, []);

  // Đồng bộ đuôi #vip trên mọi trang khi giao diện VIP đang bật.
  // Chỉ chạy sau khi đã xác thực xong để không nháy URL khi tải lại trang.
  const settled = !authLoading && !checking && (!rawActive || vipStylesState === "ready" || vipStylesState === "error");
  useEffect(() => {
    if (!settled) return;
    const hasVipHash = location.hash === VIP_HASH;
    if (active && !hasVipHash) {
      navigate(
        { pathname: location.pathname, search: location.search, hash: VIP_HASH },
        { replace: true, state: location.state },
      );
    } else if (!active && hasVipHash) {
      // Tắt giao diện VIP hoặc không có quyền VIP: #vip luôn bị xóa khỏi URL.
      navigate(
        { pathname: location.pathname, search: location.search, hash: "" },
        { replace: true, state: location.state },
      );
    }
  }, [settled, active, location.pathname, location.search, location.hash, location.state, navigate]);

  const setEnabled = useCallback(
    (next: boolean) => {
      // Không cho bật giao diện VIP khi server chưa xác nhận tài khoản là VIP.
      if (next && !isVip) return;
      writeVipUiPref(next);
      setEnabledState(next);
    },
    [isVip],
  );

  const refresh = useCallback(async () => {
    await runCheck(false);
  }, [runCheck]);

  const value = useMemo<VipThemeCtx>(
    () => ({ checking, verified, isVip, vipUntil, enabled, active, setEnabled, refresh }),
    [checking, verified, isVip, vipUntil, enabled, active, setEnabled, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVipTheme(): VipThemeCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVipTheme must be used inside VipThemeProvider");
  return c;
}
