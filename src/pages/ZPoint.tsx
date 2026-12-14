import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "./AppShell";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatVND } from "@/data/discount";
import { CalendarCheck, Check, Flame, Loader2, Lock, RefreshCcw, Sparkles, Zap } from "lucide-react";
import { AUTO_CHECKIN_PRICE, WEEKDAY_LABELS, checkinReward, formatZPoint } from "@/lib/zpoint";

interface CheckinRow {
  id: string;
  checkin_date: string;
  streak: number;
  reward: number;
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
  const { user, profile, loading: authLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [buying, setBuying] = useState(false);
  const [renewToggling, setRenewToggling] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [authLoading, user, navigate]);

  const load = async (uid: string) => {
    const { data, error } = await supabase
      .from("daily_checkins")
      .select("id,checkin_date,streak,reward")
      .eq("user_id", uid)
      .order("checkin_date", { ascending: false })
      .limit(60);
    if (!error) setRows((data as CheckinRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    load(user.id);
  }, [user]);

  const days = useMemo(() => new Set(rows.map((r) => r.checkin_date)), [rows]);
  const today = new Date();
  const todayKey = dayKey(today);
  const claimedToday = days.has(todayKey);
  const streak = useMemo(() => calcStreak(days), [days]);
  const todayReward = checkinReward(today);

  // 7 ngày của tuần này, thứ 2 đến chủ nhật.
  const week = useMemo(() => {
    const monday = startOfWeek(new Date());
    return WEEKDAY_LABELS.map((label, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      const key = dayKey(d);
      return {
        label,
        key,
        reward: checkinReward(d),
        done: days.has(key),
        isToday: key === todayKey,
      };
    });
  }, [days, todayKey]);

  const autoUntil = profile?.auto_checkin_until ? new Date(profile.auto_checkin_until) : null;
  const autoActive = !!autoUntil && autoUntil.getTime() > Date.now();
  const autoRenew = profile?.auto_checkin_renew === true;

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
      await Promise.all([load(user.id), refreshProfile()]);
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
        toast.error("Số dư không đủ. Bạn cần 20.000₫ trong ví.");
      } else if (data?.error === "already_active") {
        toast.info("Năm đầu đã đăng ký và đang còn hiệu lực. Bạn không mua thêm được 1 năm lúc này.");
      } else if (data?.ok) {
        toast.success("Đã đăng ký gói auto điểm danh 1 năm.");
      } else {
        toast.error("Không đăng ký được gói auto điểm danh.");
      }
      await refreshProfile();
    } catch (e) {
      toast.error(`Không đăng ký được: ${(e as Error).message}`);
    } finally {
      setBuying(false);
    }
  };

  const handleToggleRenew = async () => {
    if (!user || renewToggling || !autoActive) return;
    setRenewToggling(true);
    try {
      const { data, error } = await supabase.rpc("set_auto_checkin_renew", {
        p_enabled: !autoRenew,
      });
      if (error) throw new Error(error.message);
      const result = data as { ok?: boolean; renew?: boolean; error?: string } | null;
      if (!result?.ok) {
        toast.error("Không đổi được tự động gia hạn.");
        return;
      }
      toast.success(
        result.renew
          ? "Đã bật tự động gia hạn. Hệ thống sẽ trừ 20.000₫ và cộng thêm 1 năm khi gói hết hạn."
          : "Đã tắt tự động gia hạn. Gói sẽ dừng khi hết hạn, không trừ tiền tự động."
      );
      await refreshProfile();
    } catch (e) {
      toast.error(`Không đổi được tự động gia hạn: ${(e as Error).message}`);
    } finally {
      setRenewToggling(false);
    }
  };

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
          Điểm danh mỗi ngày để nhận Z-Point. Thứ 2 đến thứ 7 nhận 1 điểm, chủ nhật nhận 2 điểm.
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
              {autoActive
                ? `Còn hiệu lực đến ${autoUntil!.toLocaleDateString("vi-VN")}`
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
              ) : autoActive ? (
                <><Lock className="w-4 h-4 mr-2" /> Năm đầu đã đăng ký</>
              ) : (
                <>Đăng ký gói auto điểm danh · {formatVND(AUTO_CHECKIN_PRICE)}</>
              )}
            </Button>
            <Button
              onClick={handleToggleRenew}
              disabled={renewToggling || !autoActive || !user}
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
          <h2 className="font-display font-bold mb-3">Điểm danh gần đây</h2>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có lần điểm danh nào.</p>
          ) : (
            <div className="space-y-2">
              {rows.slice(0, 10).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-secondary/30 px-3 py-2">
                  <span className="text-sm">{new Date(r.checkin_date).toLocaleDateString("vi-VN")}</span>
                  <span className="text-sm font-bold text-warning">+{formatZPoint(r.reward)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
