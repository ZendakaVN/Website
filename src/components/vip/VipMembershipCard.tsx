import { useState } from "react";
import { CalendarClock, Check, Crown, Loader2, Lock, RefreshCcw, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useVipTheme } from "@/context/VipThemeContext";
import { db } from "@/lib/db";
import { formatVND } from "@/data/discount";
import { VIP_CHECKIN_PRICE } from "@/lib/zpoint";
import { formatVipDate } from "@/lib/vip";
import { Button } from "@/components/ui/button";
import { VipBadge } from "@/components/vip/ui";

const MEMBER_BENEFITS = [
  "Giao diện VIP toàn site",
  "Auto điểm danh mỗi ngày",
  "+0,5 Ƶ mỗi lượt nhận thưởng",
  "Huy hiệu VIP trên tài khoản",
];

function daysLeft(until: Date | null): number {
  if (!until) return 0;
  const ms = until.getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / 86_400_000));
}

// Thẻ thành viên VIP: hiển thị hạn dùng, tiến trình chu kỳ, quyền lợi và
// các thao tác mua / tự động gia hạn. Quyền VIP vẫn do server quyết định.
export function VipMembershipCard({
  id,
  className,
  compact = false,
  showActions = true,
  plain = false,
}: {
  id?: string;
  className?: string;
  compact?: boolean;
  showActions?: boolean;
  /** Dùng giao diện thường (không cần CSS VIP) khi giao diện VIP đang tắt. */
  plain?: boolean;
}) {
  const { user, profile, refreshProfile } = useAuth();
  const { isVip, vipUntil: verifiedUntil, refresh: refreshVip } = useVipTheme();
  const [buying, setBuying] = useState(false);
  const [renewToggling, setRenewToggling] = useState(false);

  const rawUntil = verifiedUntil ?? profile?.vip_until ?? null;
  const until = rawUntil ? new Date(rawUntil) : null;
  const validDate = !!until && !Number.isNaN(until.getTime());
  const active = validDate && (isVip || until.getTime() > Date.now());
  const remaining = daysLeft(validDate ? until : null);
  const progress = active ? Math.min(100, Math.max(6, Math.round((remaining / 30) * 100))) : 0;
  const renew = profile?.vip_renew === true;
  const displayName = profile?.display_name || user?.email?.split("@")[0] || "Thành viên";

  const handleBuyVip = async () => {
    if (buying || active) return;
    setBuying(true);
    try {
      const { data, error } = await (db.rpc as unknown as (
        fn: string,
      ) => Promise<{
        data: { ok?: boolean; error?: string; until?: string; refund?: number } | null;
        error: { message: string } | null;
      }>)("buy_vip_checkin");
      if (error) throw new Error(error.message);
      if (data?.error === "not_enough_balance") {
        toast.error(`Số dư không đủ. Bạn cần ${formatVND(VIP_CHECKIN_PRICE)} trong ví.`);
      } else if (data?.error === "already_active") {
        toast.info("Gói VIP đang còn hiệu lực. Bạn không mua thêm được lúc này.");
      } else if (data?.ok) {
        toast.success(
          (data.refund ?? 0) > 0
            ? "Đã đăng ký gói VIP 1 tháng. Gói auto cũ đã hủy và hoàn 10.000₫."
            : "Đã đăng ký gói VIP 1 tháng.",
        );
      } else {
        toast.error("Không đăng ký được gói VIP.");
      }
      await refreshProfile();
      await refreshVip();
    } catch (e) {
      toast.error(`Không đăng ký được: ${(e as Error).message}`);
    } finally {
      setBuying(false);
    }
  };

  const handleToggleRenew = async () => {
    if (renewToggling || !active) return;
    setRenewToggling(true);
    try {
      const { data, error } = await (db.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{
        data: { ok?: boolean; renew?: boolean; error?: string } | null;
        error: { message: string } | null;
      }>)("set_vip_renew", { p_enabled: !renew });
      if (error) throw new Error(error.message);
      if (!data?.ok) {
        toast.error("Không đổi được tự động gia hạn VIP.");
        return;
      }
      toast.success(
        data.renew
          ? `Đã bật tự động gia hạn VIP. Hệ thống sẽ trừ ${formatVND(VIP_CHECKIN_PRICE)} và cộng thêm 1 tháng khi gói hết hạn.`
          : "Đã tắt tự động gia hạn VIP. Gói VIP sẽ dừng khi hết hạn, không trừ tiền tự động.",
      );
      await refreshProfile();
    } catch (e) {
      toast.error(`Không đổi được tự động gia hạn VIP: ${(e as Error).message}`);
    } finally {
      setRenewToggling(false);
    }
  };

  if (!user) return null;

  if (plain) {
    return (
      <section
        id={id}
        className={["glass-card p-5 space-y-4", className].filter(Boolean).join(" ")}
        aria-label="Thẻ thành viên VIP"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid place-items-center w-10 h-10 rounded-xl bg-gradient-primary text-background shrink-0">
              <Crown className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold leading-tight">Gói VIP ZendakaVN</h2>
              <p className="text-xs text-muted-foreground">Premium Membership · ZDK · {String(profile?.id ?? user.id).slice(0, 4).toUpperCase()}</p>
            </div>
          </div>
          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded-full ${active ? "bg-success/15 text-success border border-success/30" : "bg-warning/15 text-warning border border-warning/30"}`}>
            {active ? "VIP Active" : "VIP"}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-secondary/30 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Thành viên</p>
            <p className="font-semibold truncate">{displayName}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {active ? "Hiệu lực đến" : "Trạng thái"}
            </p>
            <p className="text-sm font-bold text-warning">
              {active && validDate ? `${formatVipDate(rawUntil)} · còn ${remaining} ngày` : "Chưa kích hoạt"}
            </p>
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className={renew ? "text-success font-semibold" : ""}>
              Tự động gia hạn: {renew ? "Bật" : "Tắt"}
            </span>
            <span>Gia hạn {formatVND(VIP_CHECKIN_PRICE)}/tháng khi hết hạn</span>
          </div>
        )}

        {!compact && (
          <ul className="grid sm:grid-cols-2 gap-1.5">
            {MEMBER_BENEFITS.map((b) => (
              <li key={b} className="flex items-center gap-2 text-sm">
                <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                {b}
              </li>
            ))}
          </ul>
        )}

        {showActions && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {active ? (
              <>
                <Button
                  onClick={handleToggleRenew}
                  disabled={renewToggling}
                  variant="outline"
                  className={`font-bold ${renew ? "border-success/50 text-success" : ""}`}
                >
                  {renewToggling ? <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" /> : <RefreshCcw className="w-4 h-4 mr-2" aria-hidden="true" />}
                  {renew ? "Đang bật gia hạn" : "Bật gia hạn tự động"}
                </Button>
                <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-warning" aria-hidden="true" />
                  Gia hạn {formatVND(VIP_CHECKIN_PRICE)}/tháng khi hết hạn
                </span>
              </>
            ) : (
              <>
                <Button onClick={handleBuyVip} disabled={buying} className="font-bold bg-gradient-primary">
                  {buying ? <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4 mr-2" aria-hidden="true" />}
                  Kích hoạt VIP · {formatVND(VIP_CHECKIN_PRICE)}/tháng
                </Button>
                <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  Trừ từ số dư ví · Bật/tắt gia hạn bất cứ lúc nào
                </span>
              </>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      id={id}
      className={["vip-membership", compact ? "is-compact" : "", active ? "is-active" : "is-inactive", className]
        .filter(Boolean)
        .join(" ")}
      aria-label="Thẻ thành viên VIP"
    >
      <span className="vip-membership-glow" aria-hidden="true" />
      <span className="vip-membership-sheen" aria-hidden="true" />

      <div className="vip-membership-top">
        <div className="vip-membership-brand">
          <span className="vip-membership-crest" aria-hidden="true">
            <Crown />
          </span>
          <div>
            <span className="vip-membership-kicker">ZendakaVN</span>
            <span className="vip-membership-tier">Premium Membership</span>
          </div>
        </div>
        <VipBadge label={active ? "VIP Active" : "VIP"} size="md" />
      </div>

      <div className="vip-membership-identity">
        <span className="vip-membership-label">Thành viên</span>
        <strong className="vip-membership-name">{displayName}</strong>
        <span className="vip-membership-number" aria-hidden="true">
          ZDK · {String(profile?.id ?? user.id).slice(0, 4).toUpperCase()} · VIP
        </span>
      </div>

      <div className="vip-membership-status">
        <div className="vip-membership-status-row">
          <span className="vip-membership-label">
            <CalendarClock aria-hidden="true" /> {active ? "Hiệu lực đến" : "Trạng thái"}
          </span>
          <span className="vip-membership-until">
            {active && validDate ? formatVipDate(rawUntil) : "Chưa kích hoạt"}
          </span>
        </div>
        {active && (
          <>
            <div className="vip-membership-meter" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
            <div className="vip-membership-meta">
              <span>Còn {remaining} ngày</span>
              <span className={renew ? "is-on" : ""}>
                {renew ? "Tự động gia hạn: Bật" : "Tự động gia hạn: Tắt"}
              </span>
            </div>
          </>
        )}
      </div>

      {!compact && (
        <ul className="vip-membership-benefits">
          {MEMBER_BENEFITS.map((b) => (
            <li key={b}>
              <Check aria-hidden="true" />
              {b}
            </li>
          ))}
        </ul>
      )}

      {showActions && (
        <div className="vip-membership-actions">
          {active ? (
            <>
              <Button
                onClick={handleToggleRenew}
                disabled={renewToggling}
                variant="outline"
                className={`vip-btn flex-1 ${renew ? "vip-btn-on" : ""}`}
              >
                {renewToggling ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCcw aria-hidden="true" />
                )}
                {renew ? "Đang bật gia hạn" : "Bật gia hạn tự động"}
              </Button>
              <span className="vip-membership-note">
                <ShieldCheck aria-hidden="true" />
                Gia hạn {formatVND(VIP_CHECKIN_PRICE)}/tháng khi hết hạn
              </span>
            </>
          ) : (
            <>
              <Button onClick={handleBuyVip} disabled={buying} className="vip-btn vip-btn-gold flex-1">
                {buying ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles aria-hidden="true" />
                )}
                Kích hoạt VIP · {formatVND(VIP_CHECKIN_PRICE)}/tháng
              </Button>
              <span className="vip-membership-note">
                <Lock aria-hidden="true" />
                Trừ từ số dư ví · Bật/tắt gia hạn bất cứ lúc nào
              </span>
            </>
          )}
        </div>
      )}
    </section>
  );
}
