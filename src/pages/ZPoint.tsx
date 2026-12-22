import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "./AppShell";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatVND } from "@/data/discount";
import { CalendarCheck, Check, Crown, Flame, Loader2, Lock, RefreshCcw, Sparkles, Trophy, Zap } from "lucide-react";
import { AUTO_CHECKIN_PRICE, VIP_CHECKIN_PRICE, WEEKDAY_LABELS, checkinReward, formatZPoint } from "@/lib/zpoint";
import { ZPointMinigames } from "@/components/minigames/ZPointMinigames";
import { useVipTheme } from "@/context/VipThemeContext";
import { formatVipDate } from "@/lib/vip";
import { VipBadge, VipEmptyState, VipLoading, VipPageHeader, VipPanel, VipStat, VipStatusPill } from "@/components/vip/ui";

interface CheckinRow {
  id: string;
  checkin_date: string;
  streak: number;
  reward: number;
}

interface LeaderRow {
  id: string;
  display_name: string;
  z_point: number;
  background_url?: string | null;
  is_auto: boolean;
  is_vip?: boolean;
}

// Bảng "Free dẫn đầu": hạng 1 bắt buộc là người không có gói VIP/auto.
// Lọc thêm ở client để đúng ngay cả khi RPC chưa được cập nhật.
function ensureFreeFirst(rows: LeaderRow[]): LeaderRow[] {
  const byPoints = (a: LeaderRow, b: LeaderRow) =>
    b.z_point - a.z_point || a.display_name.localeCompare(b.display_name, "vi");
  const free = rows.filter((r) => !r.is_vip && !r.is_auto).sort(byPoints);
  const leader = free[0];
  if (!leader) return [];
  const rest = rows
    .filter((r) => r.id !== leader.id && r.z_point <= leader.z_point)
    .sort(byPoints);
  return [leader, ...rest];
}

// Ngày theo giờ Việt Nam, dạng YYYY-MM-DD.
function dayKey(date: Date) {
  const d = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

// Thứ 2 của tuần hiện tại.
function startOfWeek(date: Date) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function calcStreak(days: Set<string>) {
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export default function ZPointPage() {
  const { active: vip } = useVipTheme();
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [freeLeaders, setFreeLeaders] = useState<LeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [buying, setBuying] = useState(false);
  const [buyingVip, setBuyingVip] = useState(false);
  const [renewToggling, setRenewToggling] = useState(false);
  const [vipRenewToggling, setVipRenewToggling] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [authLoading, user, navigate]);

  const load = async (uid: string) => {
    const { data, error } = await db
      .from("daily_checkins")
      .select("id,checkin_date,streak,reward")
      .eq("user_id", uid)
      .order("checkin_date", { ascending: false })
      .limit(60);
    if (!error) setRows((data as CheckinRow[]) ?? []);
    setLoading(false);
  };

  const loadLeaders = async () => {
    const { data, error } = await db.rpc("public_zpoint_leaderboard");
    if (error) {
      console.error("Không tải được bảng xếp hạng Z-Point:", error);
      return;
    }
    const result = data as { top?: LeaderRow[]; free_first?: LeaderRow[] } | null;
    setLeaders(result?.top ?? []);
    setFreeLeaders(ensureFreeFirst(result?.free_first ?? []));
  };

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      // Gói auto: tự cộng điểm hôm nay và các ngày đã lỡ ngay khi mở trang,
      // không phụ thuộc vào cron trên máy chủ.
      try {
        const { data } = await (supabase.rpc as unknown as (
          fn: string
        ) => Promise<{
          data: { ok?: boolean; claimed?: number; reward?: number } | null;
          error: { message: string } | null;
        }>)("run_my_auto_checkin");
        if (!cancelled) {
          const result = data as { ok?: boolean; claimed?: number; reward?: number } | null;
          if (result?.ok && (result.claimed ?? 0) > 0 && (result.reward ?? 0) > 0) {
            toast.success(
              `Gói auto điểm danh đã cộng ${formatZPoint(result.reward)}${(result.claimed ?? 0) > 1 ? ` (${result.claimed} ngày)` : " hôm nay"}.`
            );
          }
        }
      } catch {
        // Chưa chạy SQL hoặc lỗi mạng: vẫn tải lịch sử bên dưới.
      }
      if (!cancelled) await Promise.all([load(user.id), refreshProfile(), loadLeaders()]);
    })();
    return () => {
      cancelled = true;
    };
    // load và refreshProfile ổn định qua lần vẽ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Tự cập nhật bảng xếp hạng mỗi 15 giây khi đang xem trang,
  // không cần tải lại trang.
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      loadLeaders();
    }, 15000);
    return () => clearInterval(timer);
    // loadLeaders ổn định qua lần vẽ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const days = useMemo(() => new Set(rows.map((r) => r.checkin_date)), [rows]);
  const rewardByDay = useMemo(
    () => new Map(rows.map((r) => [r.checkin_date, r.reward])),
    [rows],
  );
  const today = new Date();
  const todayKey = dayKey(today);
  const claimedToday = days.has(todayKey);
  const streak = useMemo(() => calcStreak(days), [days]);

  const autoUntil = profile?.auto_checkin_until ? new Date(profile.auto_checkin_until) : null;
  const vipUntil = profile?.vip_until ? new Date(profile.vip_until) : null;
  const autoOwned = !!autoUntil && autoUntil.getTime() > Date.now();
  const vipActive = !!vipUntil && vipUntil.getTime() > Date.now();
  // Gói VIP bao gồm auto điểm danh nên người chỉ có VIP vẫn được coi là có auto.
  const autoActive = autoOwned || vipActive;
  const autoRenew = profile?.auto_checkin_renew === true;
  const vipRenew = profile?.vip_renew === true;

  // Số Ƶ hiển thị phải khớp server: VIP cộng thêm 0.5 Ƶ, ngày đã nhận lấy số thực tế đã lưu.
  const vipBonus = vipActive ? 0.5 : 0;
  const todayStored = rewardByDay.get(todayKey);
  const todayReward = claimedToday && todayStored != null ? todayStored : checkinReward(today) + vipBonus;

  // 7 ngày của tuần này, thứ 2 đến chủ nhật.
  const monday = startOfWeek(today);
  const week = WEEKDAY_LABELS.map((label, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const key = dayKey(d);
    const done = days.has(key);
    const stored = rewardByDay.get(key);
    return {
      label,
      key,
      reward: done && stored != null ? stored : checkinReward(d) + vipBonus,
      done,
      isToday: key === todayKey,
    };
  });

  const handleClaim = async () => {
    if (!user || claiming) return;
    setClaiming(true);
    try {
      const { data, error } = await (supabase.rpc as unknown as (
        fn: string
      ) => Promise<{ data: { ok?: boolean; already?: boolean; reward?: number; streak?: number } | null; error: { message: string } | null }>)(
        "claim_daily_checkin"
      );
      if (error) throw new Error(error.message);
      if (data?.already) {
        toast.info("Hôm nay bạn đã điểm danh rồi.");
      } else if (data?.ok) {
        toast.success(`Nhận ${formatZPoint(data.reward ?? 0)} Z-Point! Chuỗi ${data.streak ?? 1} ngày.`);
      }
      await Promise.all([load(user.id), refreshProfile(), loadLeaders()]);
    } catch (e) {
      toast.error(`Không điểm danh được: ${(e as Error).message}`);
    } finally {
      setClaiming(false);
    }
  };

  const handleBuyAuto = async () => {
    if (!user || buying) return;
    setBuying(true);
    try {
      const { data, error } = await (supabase.rpc as unknown as (
        fn: string
      ) => Promise<{ data: { ok?: boolean; error?: string; until?: string } | null; error: { message: string } | null }>)(
        "buy_auto_checkin"
      );
      if (error) throw new Error(error.message);
      if (data?.error === "not_enough_balance") {
        toast.error(`Số dư không đủ. Bạn cần ${formatVND(AUTO_CHECKIN_PRICE)} trong ví.`);
      } else if (data?.error === "already_active") {
        toast.info("Năm đầu đã đăng ký và đang còn hiệu lực. Bạn không mua thêm được 1 năm lúc này.");
      } else if (data?.ok) {
        toast.success("Đã đăng ký gói auto điểm danh 1 năm.");
      } else {
        toast.error("Không đăng ký được gói auto điểm danh.");
      }
      await Promise.all([load(user.id), refreshProfile(), loadLeaders()]);
    } catch (e) {
      toast.error(`Không đăng ký được: ${(e as Error).message}`);
    } finally {
      setBuying(false);
    }
  };

  const handleBuyVip = async () => {
    if (!user || buyingVip) return;
    setBuyingVip(true);
    try {
      const { data, error } = await (db.rpc as unknown as (
        fn: string
      ) => Promise<{ data: { ok?: boolean; error?: string; until?: string; refund?: number } | null; error: { message: string } | null }>)(
        "buy_vip_checkin"
      );
      if (error) throw new Error(error.message);
      if (data?.error === "not_enough_balance") {
        toast.error(`Số dư không đủ. Bạn cần ${formatVND(VIP_CHECKIN_PRICE)} trong ví.`);
      } else if (data?.error === "already_active") {
        toast.info("Gói VIP đang còn hiệu lực. Bạn không mua thêm được lúc này.");
      } else if (data?.ok) {
        if ((data?.refund ?? 0) > 0) {
          toast.success("Đã đăng ký gói VIP 1 tháng. Gói auto cũ đã hủy và hoàn 10.000₫.");
        } else {
          toast.success("Đã đăng ký gói VIP 1 tháng.");
        }
      } else {
        toast.error("Không đăng ký được gói VIP.");
      }
      await Promise.all([load(user.id), refreshProfile(), loadLeaders()]);
    } catch (e) {
      toast.error(`Không đăng ký được: ${(e as Error).message}`);
    } finally {
      setBuyingVip(false);
    }
  };

  const handleToggleRenew = async () => {
    if (!user || renewToggling || !autoOwned) return;
    setRenewToggling(true);
    try {
      const { data, error } = await (db.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: { ok?: boolean; renew?: boolean; error?: string } | null; error: { message: string } | null }>)(
        "set_auto_checkin_renew",
        { p_enabled: !autoRenew }
      );
      if (error) throw new Error(error.message);
      const result = data;
      if (!result?.ok) {
        toast.error("Không đổi được tự động gia hạn.");
        return;
      }
      toast.success(
        result.renew
          ? `Đã bật tự động gia hạn. Hệ thống sẽ trừ ${formatVND(AUTO_CHECKIN_PRICE)} và cộng thêm 1 năm khi gói hết hạn.`
          : "Đã tắt tự động gia hạn. Gói sẽ dừng khi hết hạn, không trừ tiền tự động."
      );
      await refreshProfile();
    } catch (e) {
      toast.error(`Không đổi được tự động gia hạn: ${(e as Error).message}`);
    } finally {
      setRenewToggling(false);
    }
  };

  const handleToggleVipRenew = async () => {
    if (!user || vipRenewToggling || !vipActive) return;
    setVipRenewToggling(true);
    try {
      const { data, error } = await (db.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: { ok?: boolean; renew?: boolean; error?: string } | null; error: { message: string } | null }>)(
        "set_vip_renew",
        { p_enabled: !vipRenew }
      );
      if (error) throw new Error(error.message);
      const result = data;
      if (!result?.ok) {
        toast.error("Không đổi được tự động gia hạn VIP.");
        return;
      }
      toast.success(
        result.renew
          ? `Đã bật tự động gia hạn VIP. Hệ thống sẽ trừ ${formatVND(VIP_CHECKIN_PRICE)} và cộng thêm 1 tháng khi gói hết hạn.`
          : "Đã tắt tự động gia hạn VIP. Gói VIP sẽ dừng khi hết hạn, không trừ tiền tự động."
      );
      await refreshProfile();
    } catch (e) {
      toast.error(`Không đổi được tự động gia hạn VIP: ${(e as Error).message}`);
    } finally {
      setVipRenewToggling(false);
    }
  };

  // ---------- Giao diện VIP: bảng điều khiển Z-Point, lịch tuần, gói và bảng xếp hạng ----------
  if (vip) {
    const weekDone = week.filter((d) => d.done).length;
    const boards = [
      {
        title: "Top Z-Point toàn server",
        sub: "10 người có Ƶ cao nhất, xếp giảm dần",
        items: leaders,
      },
      {
        title: "Free dẫn đầu",
        sub: "Người không có gói VIP/auto có Ƶ cao nhất xếp hạng 1, còn lại xếp theo Ƶ",
        items: freeLeaders,
      },
    ];

    return (
      <AppShell>
        <div className="vip-page">
          <VipPageHeader
            icon={Sparkles}
            eyebrow="Z-Point & điểm danh"
            title={<>Z-<span className="vip-text-gold">Point</span></>}
            description="Điểm danh mỗi ngày để nhận Z-Point. Thứ 2 đến thứ 7 nhận 1 Ƶ, Chủ nhật nhận 2 Ƶ; thành viên VIP cộng thêm 0.5 Ƶ mỗi ngày."
            actions={<VipBadge label="Thành viên VIP" size="sm" />}
          />

          <div className="vip-stats-grid">
            <VipStat
              icon={Sparkles}
              tone="gold"
              label="Điểm của bạn"
              value={formatZPoint(profile?.z_point ?? profile?.robux_balance ?? 0)}
            />
            <VipStat icon={Flame} tone="rose" label="Chuỗi điểm danh" value={`${streak} ngày`} />
            <VipStat
              icon={Crown}
              tone="violet"
              label="Gói VIP"
              value={vipActive && vipUntil ? formatVipDate(vipUntil.toISOString()) : "Chưa đăng ký"}
              hint={vipActive ? (vipRenew ? "Tự động gia hạn: Bật" : "Tự động gia hạn: Tắt") : undefined}
            />
            <VipStat
              icon={CalendarCheck}
              tone="emerald"
              label="Hôm nay"
              value={`+${formatZPoint(todayReward)}`}
              hint={claimedToday ? (autoActive ? "Đã nhận · Auto đang chạy" : "Đã điểm danh") : autoActive ? "Auto đang chạy" : "Điểm danh thủ công"}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] items-start">
            <VipPanel
              icon={CalendarCheck}
              title="Lịch điểm danh tuần này"
              subtitle={`Thứ 2 đến thứ 7 nhận 1 Ƶ, Chủ nhật nhận 2 Ƶ${vipActive ? ", VIP cộng thêm 0.5 Ƶ mỗi ngày" : ""}. Điểm danh đủ ngày để giữ chuỗi.`}
              action={
                <VipStatusPill tone={claimedToday ? "success" : "gold"}>
                  {claimedToday ? `Hôm nay đã nhận +${formatZPoint(todayReward)}` : `Hôm nay +${formatZPoint(todayReward)}`}
                </VipStatusPill>
              }
            >
              {loading ? (
                <VipLoading label="Đang tải lịch điểm danh..." rows={2} />
              ) : (
                <>
                  <div className="vip-week">
                    {week.map((d) => (
                      <div
                        key={d.key}
                        className={`vip-day ${d.done ? "is-done" : d.isToday ? "is-today" : ""}`}
                      >
                        <span className="vip-day-label">{d.label}</span>
                        <span className="vip-day-mark">
                          {d.done ? <Check aria-hidden="true" /> : formatZPoint(d.reward)}
                        </span>
                        <span className="vip-day-state">
                          {d.done ? "Đã nhận" : d.isToday ? "Hôm nay" : "Chờ"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="vip-minigame-meter mt-4 mb-4" aria-hidden="true">
                    <span style={{ width: `${Math.round((weekDone / 7) * 100)}%` }} />
                  </div>
                  <Button
                    onClick={handleClaim}
                    disabled={claiming || claimedToday || !user}
                    className="vip-btn vip-btn-gold w-full h-12 text-base"
                  >
                    {claiming ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang điểm danh...</>
                    ) : claimedToday ? (
                      "Hôm nay đã điểm danh"
                    ) : (
                      <>Điểm danh nhận {formatZPoint(todayReward)}</>
                    )}
                  </Button>
                  {claimedToday && (
                    <p className="text-xs text-muted-foreground mt-2 text-center">
                      Hôm nay đã nhận {formatZPoint(todayReward)}. Mai quay lại để nhận tiếp.
                      {autoActive ? " Nút này sẽ tự khóa vào ngày mới khi gói auto điểm danh chạy." : ""}
                    </p>
                  )}
                </>
              )}
            </VipPanel>

            <div className="vip-package-offers" style={{ gridTemplateColumns: "1fr" }}>
              <article className="vip-package-offer">
                <div className="vip-package-offer-head">
                  <h2 className="vip-package-offer-title flex items-center gap-2">
                    <Zap className="w-4 h-4 text-warning" aria-hidden="true" /> Gói auto điểm danh
                  </h2>
                  <span className="vip-package-offer-price">
                    {formatVND(AUTO_CHECKIN_PRICE)}
                    <span className="text-[10px] font-semibold text-muted-foreground"> /năm</span>
                  </span>
                </div>
                <p className="vip-package-offer-desc">
                  Hệ thống tự điểm danh mỗi ngày cho bạn, kể cả khi bạn không vào web. Giá {formatVND(AUTO_CHECKIN_PRICE)}/năm.
                </p>
                <div className="vip-package-offer-status">
                  <span>Trạng thái</span>
                  <VipStatusPill tone={autoActive ? "success" : "muted"}>
                    {autoOwned
                      ? `Còn hiệu lực đến ${autoUntil!.toLocaleDateString("vi-VN")}`
                      : vipActive
                      ? `Đang dùng chung với gói VIP đến ${vipUntil!.toLocaleDateString("vi-VN")}`
                      : "Chưa đăng ký"}
                  </VipStatusPill>
                </div>
                <div className="vip-package-offer-actions">
                  <Button
                    onClick={handleBuyAuto}
                    disabled={buying || autoActive || !user}
                    className="vip-btn vip-btn-gold"
                  >
                    {buying ? (
                      <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Đang xử lý...</>
                    ) : autoOwned ? (
                      <><Lock aria-hidden="true" /> Năm đầu đã đăng ký</>
                    ) : vipActive ? (
                      <><Lock aria-hidden="true" /> Đang dùng gói VIP</>
                    ) : (
                      <>Đăng ký gói auto · {formatVND(AUTO_CHECKIN_PRICE)}</>
                    )}
                  </Button>
                  <Button
                    onClick={handleToggleRenew}
                    disabled={renewToggling || !autoOwned || !user}
                    variant="outline"
                    className={`vip-btn ${autoRenew ? "vip-btn-on" : "vip-btn-ghost"}`}
                  >
                    {renewToggling ? (
                      <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Đang xử lý...</>
                    ) : (
                      <><RefreshCcw aria-hidden="true" /> Gia hạn: {autoRenew ? "Bật" : "Tắt"}</>
                    )}
                  </Button>
                </div>
              </article>

              <article className="vip-package-offer is-featured">
                <div className="vip-package-offer-head">
                  <h2 className="vip-package-offer-title flex flex-wrap items-center gap-2">
                    <Crown className="w-4 h-4 text-warning" aria-hidden="true" /> Gói VIP 1 tháng
                    <VipBadge label="VIP" size="xs" />
                  </h2>
                  <span className="vip-package-offer-price">
                    {formatVND(VIP_CHECKIN_PRICE)}
                    <span className="text-[10px] font-semibold text-muted-foreground"> /tháng</span>
                  </span>
                </div>
                <p className="vip-package-offer-desc">
                  Bao gồm auto điểm danh mỗi ngày và cộng thêm 0.5 Ƶ mỗi lần nhận thưởng (điểm danh và mini game).
                </p>
                <div className="vip-package-offer-status">
                  <span>Trạng thái</span>
                  <VipStatusPill tone={vipActive ? "success" : "muted"}>
                    {vipActive ? `Còn hiệu lực đến ${vipUntil!.toLocaleDateString("vi-VN")}` : "Chưa đăng ký"}
                  </VipStatusPill>
                </div>
                <div className="vip-package-offer-actions">
                  <Button
                    onClick={handleBuyVip}
                    disabled={buyingVip || vipActive || !user}
                    className="vip-btn vip-btn-gold"
                  >
                    {buyingVip ? (
                      <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Đang xử lý...</>
                    ) : vipActive ? (
                      <><Lock aria-hidden="true" /> Gói VIP đang hiệu lực</>
                    ) : (
                      <>Đăng ký gói VIP · {formatVND(VIP_CHECKIN_PRICE)}</>
                    )}
                  </Button>
                  <Button
                    onClick={handleToggleVipRenew}
                    disabled={vipRenewToggling || !vipActive || !user}
                    variant="outline"
                    className={`vip-btn ${vipRenew ? "vip-btn-on" : "vip-btn-ghost"}`}
                  >
                    {vipRenewToggling ? (
                      <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Đang xử lý...</>
                    ) : (
                      <><RefreshCcw aria-hidden="true" /> Gia hạn VIP: {vipRenew ? "Bật" : "Tắt"}</>
                    )}
                  </Button>
                </div>
              </article>
            </div>
          </div>

          <div className="mt-4">
            <ZPointMinigames onReward={loadLeaders} />
          </div>

          <div className="grid md:grid-cols-2 gap-4 mt-4">
            {boards.map((board) => (
              <VipPanel key={board.title} icon={Trophy} title={board.title} subtitle={board.sub}>
                {board.items.length === 0 ? (
                  <VipEmptyState
                    icon={Trophy}
                    title="Chưa có ai có Z-Point"
                    description="Bảng xếp hạng sẽ hiển thị khi có người nhận thưởng đầu tiên."
                  />
                ) : (
                  <div className="vip-rank-list">
                    {board.items.map((r, i) => (
                      <div
                        key={r.id}
                        className={`vip-rank-row ${i === 0 ? "is-first" : ""} ${r.id === user?.id ? "is-me" : ""}`}
                      >
                        <span className="vip-rank-index">{i + 1}</span>
                        <span className="vip-rank-avatar">
                          {r.background_url ? (
                            <img src={r.background_url} alt="" width="34" height="34" loading="lazy" />
                          ) : (
                            (r.display_name || "?").charAt(0).toUpperCase()
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-foreground">
                            {r.display_name}
                          </span>
                          <span className="vip-rank-badges">
                            {r.is_vip && <VipStatusPill tone="gold">VIP</VipStatusPill>}
                            {r.is_auto && <VipStatusPill tone="warning">Auto</VipStatusPill>}
                            {!r.is_auto && !r.is_vip && <VipStatusPill tone="muted">Free</VipStatusPill>}
                          </span>
                        </span>
                        <span className="vip-rank-points">{formatZPoint(r.z_point)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </VipPanel>
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="flex items-center gap-2 mb-1">
          <Sparkles className="w-6 h-6 text-warning" />
          <h1 className="text-2xl font-display font-bold">
            Z-<span className="text-warning">Point</span>
          </h1>
        </div>
        <p className="text-sm text-muted-foreground mb-6">
          Điểm danh mỗi ngày để nhận Z-Point. Thứ 2 đến thứ 7 nhận 1 Ƶ, Chủ nhật nhận 2 Ƶ; thành viên VIP cộng thêm 0.5 Ƶ mỗi ngày.
        </p>

        <div className="glass-card p-5 sm:p-6 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Điểm của bạn</p>
              <p className="text-3xl font-display font-black text-warning">
                {formatZPoint(profile?.z_point ?? profile?.robux_balance ?? 0)}
              </p>
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-warning/10 border border-warning/30">
              <Flame className="w-4 h-4 text-warning" />
              <span className="text-sm font-bold">Chuỗi {streak} ngày</span>
            </div>
          </div>
        </div>

        <div className="glass-card p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <CalendarCheck className="w-5 h-5 text-primary" />
            <h2 className="font-display font-bold text-lg">Điểm danh hàng ngày</h2>
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary/50" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {week.map((d) => (
                  <div
                    key={d.key}
                    className={`rounded-xl border p-2 text-center transition-all ${
                      d.done
                        ? "bg-success/15 border-success/40"
                        : d.isToday
                        ? "bg-warning/15 border-warning/50 shadow-glow"
                        : "bg-secondary/30 border-border/50"
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{d.label}</p>
                    <div className="my-1 flex justify-center">
                      {d.done ? (
                        <Check className="w-4 h-4 text-success" />
                      ) : (
                        <span className={`text-xs font-black ${d.isToday ? "text-warning" : "text-foreground/70"}`}>
                          {formatZPoint(d.reward)}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground">{d.done ? "Đã nhận" : d.isToday ? "Hôm nay" : "Chờ"}</p>
                  </div>
                ))}
              </div>

              <Button
                onClick={handleClaim}
                disabled={claiming || claimedToday || !user}
                className="w-full mt-5 h-11 font-bold bg-gradient-primary"
              >
                {claiming ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang điểm danh...</>
                ) : claimedToday ? (
                  "Hôm nay đã điểm danh"
                ) : (
                  <>Điểm danh nhận {formatZPoint(todayReward)}</>
                )}
              </Button>
              {claimedToday && (
                <p className="text-xs text-muted-foreground mt-2 text-center">
                  Hôm nay đã nhận {formatZPoint(todayReward)}. Mai quay lại để nhận tiếp.{autoActive ? " Nút này sẽ tự khóa vào ngày mới khi gói auto điểm danh chạy." : ""}
                </p>
              )}
            </>
          )}
        </div>

        <div className="glass-card p-5 sm:p-6 mt-5">
          <div className="flex items-center gap-2 mb-1">
            <Zap className="w-5 h-5 text-warning" />
            <h2 className="font-display font-bold text-lg">Gói auto điểm danh</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Hệ thống tự điểm danh mỗi ngày cho bạn, kể cả khi bạn không vào web. Giá {formatVND(AUTO_CHECKIN_PRICE)}/năm.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/30 px-3 py-2 mb-4">
            <span className="text-sm font-semibold">Trạng thái</span>
            <span className={`text-sm font-bold ${autoActive ? "text-success" : "text-muted-foreground"}`}>
              {autoOwned
                ? `Còn hiệu lực đến ${autoUntil!.toLocaleDateString("vi-VN")}`
                : vipActive
                ? `Đang dùng chung với gói VIP đến ${vipUntil!.toLocaleDateString("vi-VN")}`
                : "Chưa đăng ký"}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleBuyAuto}
              disabled={buying || autoActive || !user}
              className="flex-1 h-11 font-bold"
              variant={autoActive ? "outline" : "default"}
            >
              {buying ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang xử lý...</>
              ) : autoOwned ? (
                <><Lock className="w-4 h-4 mr-2" /> Năm đầu đã đăng ký</>
              ) : vipActive ? (
                <><Lock className="w-4 h-4 mr-2" /> Đang dùng gói VIP</>
              ) : (
                <>Đăng ký gói auto điểm danh · {formatVND(AUTO_CHECKIN_PRICE)}</>
              )}
            </Button>
            <Button
              onClick={handleToggleRenew}
              disabled={renewToggling || !autoOwned || !user}
              variant="outline"
              className={`h-11 font-bold ${autoRenew ? "border-success/50 text-success" : ""}`}
            >
              {renewToggling ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang xử lý...</>
              ) : (
                <><RefreshCcw className="w-4 h-4 mr-2" /> Tự động gia hạn: {autoRenew ? "Đang bật" : "Đang tắt"}</>
              )}
            </Button>
          </div>
        </div>

        <div className="glass-card p-5 sm:p-6 mt-5">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-5 h-5 text-warning" />
            <h2 className="font-display font-bold text-lg">Gói VIP 1 tháng</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Bao gồm auto điểm danh mỗi ngày và cộng thêm 0.5 Ƶ mỗi lần nhận thưởng (điểm danh và mini game). Giá {formatVND(VIP_CHECKIN_PRICE)}/tháng.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/30 px-3 py-2 mb-4">
            <span className="text-sm font-semibold">Trạng thái</span>
            <span className={`text-sm font-bold ${vipActive ? "text-success" : "text-muted-foreground"}`}>
              {vipActive
                ? `Còn hiệu lực đến ${vipUntil!.toLocaleDateString("vi-VN")}`
                : "Chưa đăng ký"}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleBuyVip}
              disabled={buyingVip || vipActive || !user}
              className="flex-1 h-11 font-bold"
              variant={vipActive ? "outline" : "default"}
            >
              {buyingVip ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang xử lý...</>
              ) : vipActive ? (
                <><Lock className="w-4 h-4 mr-2" /> Gói VIP đang hiệu lực</>
              ) : (
                <>Đăng ký gói VIP · {formatVND(VIP_CHECKIN_PRICE)}</>
              )}
            </Button>
            <Button
              onClick={handleToggleVipRenew}
              disabled={vipRenewToggling || !vipActive || !user}
              variant="outline"
              className={`h-11 font-bold ${vipRenew ? "border-success/50 text-success" : ""}`}
            >
              {vipRenewToggling ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang xử lý...</>
              ) : (
                <><RefreshCcw className="w-4 h-4 mr-2" /> Tự động gia hạn: {vipRenew ? "Đang bật" : "Đang tắt"}</>
              )}
            </Button>
          </div>
        </div>

        <div className="mt-5">
          <ZPointMinigames onReward={loadLeaders} />
        </div>

        <div className="grid md:grid-cols-2 gap-5 mt-5">
          {[
            {
              title: "Top Z-Point toàn server",
              sub: "10 người có Ƶ cao nhất, xếp giảm dần",
              items: leaders,
            },
            {
              title: "Free dẫn đầu",
              sub: "Người không có gói VIP/auto có Ƶ cao nhất xếp hạng 1, còn lại xếp theo Ƶ",
              items: freeLeaders,
            },
          ].map((board) => (
            <div key={board.title} className="glass-card p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-1">
                <Trophy className="w-5 h-5 text-warning" />
                <h2 className="font-display font-bold text-lg">{board.title}</h2>
              </div>
              <p className="text-xs text-muted-foreground mb-4">{board.sub}</p>
              {board.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có ai có Z-Point.</p>
              ) : (
                <div className="space-y-1.5">
                  {board.items.map((r, i) => (
                    <div
                      key={r.id}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 ${
                        r.id === user?.id
                          ? "bg-warning/15 border border-warning/50"
                          : i === 0
                          ? "bg-warning/10 border border-warning/30"
                          : "bg-secondary/30 border border-transparent"
                      }`}
                    >
                      <span className={`w-6 text-center text-sm font-black ${i === 0 ? "text-warning" : "text-muted-foreground"}`}>
                        {i + 1}
                      </span>
                      <span className="w-8 h-8 rounded-full overflow-hidden border border-border/60 bg-secondary shrink-0">
                        {r.background_url ? (
                          <img src={r.background_url} alt="" width="32" height="32" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-[10px] font-bold uppercase">
                            {(r.display_name || "?").charAt(0)}
                          </span>
                        )}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block truncate text-sm font-semibold">{r.display_name}</span>
                        <span className="inline-flex flex-wrap gap-1 mt-0.5">
                          {r.is_vip && (
                            <span className="text-[10px] font-bold px-1.5 py-px rounded bg-primary/15 text-primary">VIP</span>
                          )}
                          {r.is_auto && (
                            <span className="text-[10px] font-bold px-1.5 py-px rounded bg-warning/15 text-warning">Auto</span>
                          )}
                          {!r.is_auto && !r.is_vip && (
                            <span className="text-[10px] font-bold px-1.5 py-px rounded bg-secondary text-muted-foreground">Free</span>
                          )}
                        </span>
                      </span>
                      <span className="text-sm font-black text-warning">{formatZPoint(r.z_point)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

      </div>
    </AppShell>
  );
}
