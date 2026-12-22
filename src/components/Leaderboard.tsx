import { useEffect, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useQuery, useQueryClient } from "@tanstack/react-query"; // Đề xuất dùng React Query
import { formatVND } from "@/data/discount";
import { Trophy, Crown, Medal, Calendar } from "lucide-react";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipEmptyState, VipPanel } from "@/components/vip/ui";

interface Row {
  id: string;
  display_name: string;
  total_deposited: number;
  background_url?: string | null;
}

// Màu riêng cho từng hạng: 1 vàng, 2 bạc, 3 đồng.
const RANK_STYLES = [
  {
    row: "bg-gradient-to-r from-amber-400/25 via-yellow-300/10 to-transparent border-amber-400/50",
    badge: "bg-gradient-to-br from-amber-400 to-orange-500 text-background shadow-[0_0_12px_rgba(251,191,36,0.6)]",
    ring: "border-amber-400/80",
    bar: "bg-gradient-to-t from-amber-500/70 via-yellow-400/50 to-amber-200/40 border-amber-300/70",
    text: "text-amber-400",
  },
  {
    row: "bg-gradient-to-r from-slate-300/20 via-slate-200/8 to-transparent border-slate-300/40",
    badge: "bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900 shadow-[0_0_10px_rgba(203,213,225,0.45)]",
    ring: "border-slate-300/80",
    bar: "bg-gradient-to-t from-slate-500/60 via-slate-400/45 to-slate-200/35 border-slate-300/60",
    text: "text-slate-300",
  },
  {
    row: "bg-gradient-to-r from-orange-500/20 via-amber-600/8 to-transparent border-orange-500/40",
    badge: "bg-gradient-to-br from-orange-400 to-rose-500 text-background shadow-[0_0_10px_rgba(251,146,60,0.5)]",
    ring: "border-orange-400/80",
    bar: "bg-gradient-to-t from-orange-600/60 via-orange-500/45 to-amber-300/30 border-orange-400/60",
    text: "text-orange-400",
  },
];

// Màu chủ đề cho mỗi bảng.
const THEMES = {
  warning: {
    iconBox: "bg-gradient-to-br from-amber-400/25 to-orange-500/15 border-amber-400/40",
    iconColor: "text-amber-400",
    title: "from-amber-300 via-yellow-400 to-orange-500",
    pill: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  },
  accent: {
    iconBox: "bg-gradient-to-br from-fuchsia-500/25 to-violet-600/15 border-fuchsia-400/40",
    iconColor: "text-fuchsia-400",
    title: "from-fuchsia-300 via-violet-400 to-cyan-400",
    pill: "bg-fuchsia-400/15 text-fuchsia-300 border-fuchsia-400/30",
  },
} as const;

export function Leaderboard() {
  const queryClient = useQueryClient();
  const { active: vip } = useVipTheme();
  const currentMonth = new Date().getMonth() + 1;

  // Thay vì useEffect + useState, dùng useQuery code sẽ ngắn và nhanh hơn
  const { data: allTime = [] } = useQuery({
    queryKey: ['leaderboard-alltime'],
    queryFn: async () => {
      const { data } = await db.from("public_leaderboard").select("id,display_name,total_deposited,background_url").order("total_deposited", { ascending: false }).limit(10);
      return (data as Row[]) || [];
    },
    staleTime: 30000, // Cache dữ liệu trong 30 giây
  });

  // Tương tự cho monthly leaderboard...
  const { data: monthly = [] } = useQuery({
    queryKey: ['leaderboard-monthly'],
    queryFn: async () => {
      const { data, error } = await db.rpc('get_monthly_leaderboard');
      if (error) {
        console.error("Lỗi lấy top tháng:", error);
        return [];
      }
      return (data as Row[]) || [];
    },
    staleTime: 30000, // Cache dữ liệu trong 30 giây
  });

  useEffect(() => {
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['leaderboard-alltime'] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard-monthly'] });
    };

    const ch = supabase.channel("lb")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions" }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [queryClient]);

  const rankIcon = (i: number) =>
    i === 0 ? <Crown className="w-4 h-4 text-amber-400" /> :
    i === 1 ? <Medal className="w-4 h-4 text-slate-300" /> :
    i === 2 ? <Medal className="w-4 h-4 text-orange-400" /> :
    <span className="text-muted-foreground font-semibold w-4 text-center text-xs">{i + 1}</span>;

  const ListSection = ({
    title,
    icon: TitleIcon,
    items,
    variant = "warning",
  }: {
    title: string;
    icon: ReactNode;
    items: Row[];
    variant?: keyof typeof THEMES;
  }) => {
    const top3 = items.slice(0, 3);
    const theme = THEMES[variant];

    return (
      <div className="flex flex-col">
        <div className="flex items-center gap-2.5 mb-4 sm:mb-6">
          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${theme.iconBox} ${theme.iconColor}`}>
            {TitleIcon}
          </div>
          <div className="min-w-0">
            <h3 className={`font-display font-bold text-lg leading-tight bg-gradient-to-r ${theme.title} bg-clip-text text-transparent`}>
              {title}
            </h3>
            <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground/80">
              {items.length} người dẫn đầu
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Chưa có dữ liệu</p>
        ) : (
          <div className="flex flex-col">
            {/* Biểu đồ cột Podium cho Top 3 */}
            <div className="flex items-end justify-center gap-1.5 sm:gap-2 mb-8 h-28 sm:h-36 pt-14 sm:pt-16 px-1">
              {/* Hạng 2 */}
              {top3[1] && (
                <div className="flex-1 flex flex-col items-center min-w-0 h-full justify-end">
                  <div className="text-[8px] sm:text-[10px] font-bold text-slate-300 mb-1 truncate w-full text-center">{formatVND(top3[1].total_deposited)}</div>
                  <div className={`w-full rounded-t-lg border-t border-x relative transition-[height] duration-500 ease-out flex flex-col items-center justify-start pt-2 ${RANK_STYLES[1].bar}`} style={{ height: '42%' }}>
                    <span className="absolute top-1.5 text-[8px] font-black text-slate-900/70">#2</span>
                    <div className="absolute -top-14 sm:-top-[4.5rem] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
                      <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 ${RANK_STYLES[1].ring} bg-secondary overflow-hidden shadow-[0_0_10px_rgba(203,213,225,0.4)]`}>
                        {top3[1].background_url ? (
                          <img src={top3[1].background_url} alt="Top 2 Avatar" width="32" height="32" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] font-bold uppercase">
                            {top3[1].display_name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300" />
                    </div>
                  </div>
                  <div className="text-[9px] font-bold mt-1 truncate w-full text-center text-slate-300">{top3[1].display_name.split(' ')[0]}</div>
                </div>
              )}

              {/* Hạng 1 */}
              {top3[0] && (
                <div className="flex-1 flex flex-col items-center min-w-0 h-full justify-end">
                  <div className="text-[9px] sm:text-[11px] font-bold text-amber-300 mb-1 truncate w-full text-center drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]">{formatVND(top3[0].total_deposited)}</div>
                  <div className={`w-full rounded-t-xl border-x border-t relative shadow-[0_0_24px_rgba(251,191,36,0.35)] transition-[height] duration-500 ease-out flex flex-col items-center justify-start pt-2 ${RANK_STYLES[0].bar}`} style={{ height: '82%' }}>
                    <span className="absolute top-2 text-[9px] font-black text-amber-900/70">#1</span>
                                        <div className="absolute -top-14 sm:-top-[4.5rem] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
                      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 ${RANK_STYLES[0].ring} bg-secondary overflow-hidden shadow-glow ring-2 ring-amber-400/30`}>
                        {top3[0].background_url ? (
                          <img src={top3[0].background_url} alt="Top 1 Avatar" width="40" height="40" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-bold uppercase">
                            {top3[0].display_name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 animate-bounce drop-shadow-[0_0_6px_rgba(251,191,36,0.8)]" />
                    </div>
                  </div>
                  <div className="text-[10px] font-bold mt-1 truncate w-full text-center text-amber-300">{top3[0].display_name.split(' ')[0]}</div>
                </div>
              )}

              {/* Hạng 3 */}
              {top3[2] && (
                <div className="flex-1 flex flex-col items-center min-w-0 h-full justify-end">
                  <div className="text-[8px] sm:text-[10px] font-bold text-orange-300 mb-1 truncate w-full text-center">{formatVND(top3[2].total_deposited)}</div>
                  <div className={`w-full rounded-t-lg border-t border-x relative transition-[height] duration-500 ease-out flex flex-col items-center justify-start pt-2 ${RANK_STYLES[2].bar}`} style={{ height: '20%' }}>
                    <span className="absolute top-1 text-[8px] font-black text-orange-950/70">#3</span>
                                        <div className="absolute -top-14 sm:-top-[4.5rem] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
                      <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 ${RANK_STYLES[2].ring} bg-secondary overflow-hidden shadow-[0_0_10px_rgba(251,146,60,0.4)]`}>
                        {top3[2].background_url ? (
                          <img src={top3[2].background_url} alt="Top 3 Avatar" width="32" height="32" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] font-bold uppercase">
                            {top3[2].display_name.charAt(0)}
                          </div>
                        )}
                      </div>
                      <Medal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-400" />
                    </div>
                  </div>
                  <div className="text-[9px] font-bold mt-1 truncate w-full text-center text-orange-300">{top3[2].display_name.split(' ')[0]}</div>
                </div>
              )}
            </div>

            {/* Danh sách đầy đủ thành từng dòng */}
            <div className="space-y-1.5">
              {items.slice(0, 7).map((r, i) => (
                <div
                  key={r.id}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-smooth ${
                    i < 3
                      ? RANK_STYLES[i].row
                      : "bg-secondary/15 border-transparent hover:bg-secondary/30 hover:border-border/60"
                  }`}
                >
                  <div className="w-6 flex justify-center">{rankIcon(i)}</div>
                  {/* Avatar website nhỏ bên cạnh tên */}
                  <div className={`w-6 h-6 rounded-full overflow-hidden border bg-secondary shrink-0 shadow-sm ${i < 3 ? RANK_STYLES[i].ring : "border-border/50"}`}>
                    {r.background_url ? (
                      <img src={r.background_url} alt="User Avatar" width="24" height="24" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[8px] font-bold text-muted-foreground bg-muted/30 uppercase">
                        {r.display_name.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div className={`flex-1 truncate font-medium text-[11px] ${i < 3 ? "text-foreground font-semibold" : "text-foreground/85"}`}>{r.display_name}</div>
                  <div className={`text-[11px] font-bold ${i < 3 ? RANK_STYLES[i].text : "text-muted-foreground"}`}>{formatVND(r.total_deposited)}</div>
                </div>
              ))}
            </div>

          </div>
        )}
      </div>
    );
  };

  // ---------- Giao diện VIP: hai bảng xếp hạng dạng danh sách huy chương ----------
  if (vip) {
    const Board = ({
      title,
      icon,
      items,
    }: {
      title: string;
      icon: typeof Trophy;
      items: Row[];
    }) => (
      <VipPanel icon={icon} title={title} subtitle="Cập nhật realtime khi có giao dịch mới.">
        {items.length === 0 ? (
          <VipEmptyState
            icon={Trophy}
            title="Chưa có dữ liệu xếp hạng"
            description="Bảng xếp hạng sẽ hiển thị ngay khi có giao dịch đầu tiên."
          />
        ) : (
          <>
            {/* Top 3 xếp thành 3 cột theo thứ hạng 1, 2, 3 từ trái sang phải */}
            <div className="vip-rank-cols">
              {items.slice(0, 3).map((r, i) => (
                <div key={r.id} className={`vip-rank-col is-${i + 1}`}>
                  <span className="vip-rank-col-place">
                    {i === 0 ? (
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Medal className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    #{i + 1}
                  </span>
                  <span className="vip-rank-col-avatar">
                    {r.background_url ? (
                      <img src={r.background_url} alt="" width="46" height="46" loading="lazy" />
                    ) : (
                      (r.display_name || "?").charAt(0).toUpperCase()
                    )}
                  </span>
                  <span className="vip-rank-col-name" title={r.display_name}>
                    {r.display_name}
                  </span>
                  <span className="vip-rank-col-points">{formatVND(r.total_deposited)}</span>
                </div>
              ))}
            </div>
            {items.length > 3 && (
              <div className="vip-rank-list">
                {items.slice(3).map((r, i) => (
                  <div key={r.id} className="vip-rank-row">
                    <span className="vip-rank-index">{i + 4}</span>
                    <span className="vip-rank-avatar">
                      {r.background_url ? (
                        <img src={r.background_url} alt="" width="34" height="34" loading="lazy" />
                      ) : (
                        (r.display_name || "?").charAt(0).toUpperCase()
                      )}
                    </span>
                    <span className="vip-rank-name">{r.display_name}</span>
                    <span className="vip-rank-points">{formatVND(r.total_deposited)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </VipPanel>
    );

    return (
      <div className="xl:col-span-2 flex flex-col gap-4 h-full">
        <Board title="Top nạp server" icon={Trophy} items={allTime} />
        <Board title={`Top nạp tháng ${currentMonth}`} icon={Calendar} items={monthly} />
      </div>
    );
  }

  return (
    <div className="glass-card p-5 sm:p-6 xl:col-span-2 flex flex-col h-full max-h-[450px] overflow-hidden">
      <div className="grid sm:grid-cols-2 gap-y-6 sm:gap-x-0 min-h-0 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-warning/20 [&::-webkit-scrollbar-thumb]:rounded-full">
        <div className="flex flex-col sm:pr-6 md:pr-8">
          <ListSection title="Top nạp server" icon={<Trophy className="w-5 h-5" />} items={allTime} variant="warning" />
        </div>
        <div className="border-t sm:border-t-0 sm:border-l border-border/40 pt-6 sm:pt-0 sm:pl-6 md:pl-8 flex flex-col">
          <ListSection title={`Top nạp tháng ${currentMonth}`} icon={<Calendar className="w-5 h-5" />} items={monthly} variant="accent" />
        </div>
      </div>
    </div>
  );
}
