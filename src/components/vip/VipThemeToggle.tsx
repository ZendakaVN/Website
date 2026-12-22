import { useVipTheme } from "@/context/VipThemeContext";
import { Crown, Eye, Palette, ShieldCheck } from "lucide-react";
import { formatVipDate } from "@/lib/vip";
import { VipBadge } from "@/components/vip/ui";

// Mục "Giao diện VIP" trong trang Cài đặt.
// Chỉ hiển thị khi SERVER xác nhận tài khoản đang là VIP còn hạn.
export function VipThemeToggle() {
  const { checking, verified, isVip, enabled, active, setEnabled, vipUntil } = useVipTheme();

  // Không phải VIP / VIP hết hạn / RPC lỗi / đang kiểm tra: không hiển thị mục này.
  if (checking || !verified || !isVip) return null;

  // Khi giao diện VIP đang tắt, CSS VIP chưa được tải: dùng giao diện thường.
  if (!active) {
    return (
      <section
        className="glass-card p-5"
        aria-labelledby="vip-theme-title"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-primary/30 bg-primary/10 text-[11px] font-semibold text-primary mb-2">
              <Palette className="w-3.5 h-3.5" aria-hidden="true" /> Trải nghiệm riêng
            </span>
            <h2 id="vip-theme-title" className="font-display font-bold flex flex-wrap items-center gap-2">
              <Crown className="w-4 h-4 text-warning" aria-hidden="true" />
              Giao diện VIP
            </h2>
            <p className="text-sm text-muted-foreground mt-1.5 max-w-xl">
              Bật để dùng bố cục, thanh điều hướng và bộ thành phần VIP riêng trên toàn website. Giao diện VIP hỗ trợ cả
              Sáng/Tối; đổi trong mục <strong className="text-foreground/90">Giao diện</strong>. Khi bật, địa chỉ các trang
              có thêm đuôi <code className="text-foreground/90">#vip</code>. Lựa chọn này chỉ lưu trên thiết bị này và
              không làm thay đổi theme Sáng/Tối đã chọn.
            </p>
            {vipUntil && (
              <p className="text-sm text-muted-foreground mt-2 flex flex-wrap items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                VIP còn hiệu lực đến{" "}
                <span className="font-semibold text-foreground/90">{formatVipDate(vipUntil)}</span>.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
            <span
              id="vip-theme-state"
              className={`text-xs font-bold whitespace-nowrap ${enabled ? "text-warning" : "text-muted-foreground"}`}
            >
              {enabled ? "Đang bật" : "Đang tắt"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-labelledby="vip-theme-title"
              aria-describedby="vip-theme-state"
              onClick={() => setEnabled(!enabled)}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors ${
                enabled ? "border-primary/60 bg-gradient-primary" : "border-border bg-secondary"
              }`}
            >
              <span
                aria-hidden="true"
                className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  enabled ? "translate-x-7" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className="vip-panel vip-panel-gold"
      aria-labelledby="vip-theme-title"
    >
      <div className="vip-theme-card">
        <div className="min-w-0">
          <span className="vip-eyebrow mb-2">
            <Palette aria-hidden="true" /> Trải nghiệm riêng
          </span>
          <h2 id="vip-theme-title" className="vip-panel-title flex flex-wrap items-center gap-2">
            <Crown className="w-4 h-4 text-warning" aria-hidden="true" />
            Giao diện VIP
            <VipBadge label="VIP Exclusive" size="xs" />
          </h2>
          <p className="vip-panel-sub mt-1.5 max-w-xl">
            Bật để dùng bố cục, thanh điều hướng và bộ thành phần VIP riêng trên toàn website. Giao diện VIP hỗ trợ cả
            Sáng/Tối; đổi trong mục <strong className="text-foreground/90">Giao diện</strong>. Khi bật, địa chỉ các trang
            có thêm đuôi <code className="text-foreground/90">#vip</code>. Lựa chọn này chỉ lưu trên thiết bị này và
            không làm thay đổi theme Sáng/Tối đã chọn.
          </p>
          {vipUntil && (
            <p className="vip-panel-sub mt-2 flex flex-wrap items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
              VIP còn hiệu lực đến{" "}
              <span className="font-semibold text-foreground/90">{formatVipDate(vipUntil)}</span>.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:items-end shrink-0">
          <div className="vip-theme-preview" aria-hidden="true">
            <span className="vip-theme-swatch vip-theme-swatch-a" />
            <span className="vip-theme-swatch vip-theme-swatch-b" />
            <span className="hidden sm:grid place-items-center w-9 h-9 rounded-xl border border-warning/30 bg-warning/10 text-warning">
              <Eye className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span
              id="vip-theme-state"
              className={`text-xs font-bold whitespace-nowrap ${enabled ? "text-warning" : "text-muted-foreground"}`}
            >
              {enabled ? "Đang bật" : "Đang tắt"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-labelledby="vip-theme-title"
              aria-describedby="vip-theme-state"
              onClick={() => setEnabled(!enabled)}
              className="vip-switch"
            >
              <span className="vip-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
