import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Boxes, Brain, Gamepad2, Hash, LayoutGrid, Loader2, Lock, Play, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useVipTheme } from "@/context/VipThemeContext";
import { Button } from "@/components/ui/button";
import { VipBadge, VipLoading, VipPanel } from "@/components/vip/ui";
import { MinigameDialog, type ActiveMinigame } from "@/components/minigames/MinigameDialog";
import {
  DAILY_MINIGAME_LIMIT,
  MINIGAMES,
  callRpc,
  minigameRewardLines,
  type MinigameId,
  type MinigameStatus,
} from "@/lib/minigames";

interface ZPointMinigamesProps {
  /** Gọi sau khi nhận thưởng xong (ví dụ để làm mới bảng xếp hạng). */
  onReward?: () => void;
}

// Khu "Mini game kiếm Z-Point" dùng chung cho trang chủ và trang Z-Point.
// Mọi lượt chơi, phần thưởng và giới hạn ngày đều do RPC server quyết định.
export function ZPointMinigames({ onReward }: ZPointMinigamesProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { active: vip } = useVipTheme();
  const vipActive = !!profile?.vip_until && new Date(profile.vip_until).getTime() > Date.now();
  const navigate = useNavigate();
  const [mgStatus, setMgStatus] = useState({ used: 0, limit: DAILY_MINIGAME_LIMIT, remaining: DAILY_MINIGAME_LIMIT });
  const [activeGame, setActiveGame] = useState<ActiveMinigame | null>(null);
  const [startingGame, setStartingGame] = useState<MinigameId | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const loadMinigameStatus = useCallback(async () => {
    if (!user) {
      setMgStatus({ used: 0, limit: DAILY_MINIGAME_LIMIT, remaining: DAILY_MINIGAME_LIMIT });
      return;
    }
    setCheckingStatus(true);
    const { data, error } = await callRpc<MinigameStatus>("my_minigame_status");
    setCheckingStatus(false);
    if (error || !data) return;
    setMgStatus({ used: data.used, limit: data.limit, remaining: data.remaining });
  }, [user]);

  useEffect(() => {
    void loadMinigameStatus();
  }, [loadMinigameStatus]);

  const handlePlayMinigame = async (game: MinigameId) => {
    if (!user) {
      toast.info("Hãy đăng nhập để chơi mini game kiếm Z-Point.");
      navigate("/auth");
      return;
    }
    if (startingGame) return;
    setStartingGame(game);
    try {
      const { data, error } = await callRpc<{
        ok?: boolean;
        play_id?: string;
        error?: string;
        used?: number;
        limit?: number;
        remaining?: number;
      }>("start_minigame", { p_game: game });
      if (error) {
        toast.error(`Không bắt đầu được mini game: ${error}`);
        return;
      }
      if (!data?.ok || !data.play_id) {
        if (data?.error === "limit_reached") {
          toast.error(`Đã nhận đủ ${DAILY_MINIGAME_LIMIT} lần Z-Point hôm nay rồi.`);
          setMgStatus({
            used: data.used ?? DAILY_MINIGAME_LIMIT,
            limit: data.limit ?? DAILY_MINIGAME_LIMIT,
            remaining: 0,
          });
        } else {
          toast.error("Không bắt đầu được mini game.");
        }
        return;
      }
      setMgStatus({
        used: data.used ?? 0,
        limit: data.limit ?? DAILY_MINIGAME_LIMIT,
        remaining: data.remaining ?? 0,
      });
      setActiveGame({ game, playId: data.play_id, remaining: data.remaining ?? 0 });
    } catch (e) {
      toast.error(`Không bắt đầu được mini game: ${(e as Error).message}`);
    } finally {
      setStartingGame(null);
    }
  };

  const handleAfterReward = () => {
    void Promise.all([refreshProfile(), loadMinigameStatus()]);
    onReward?.();
  };

  const dialog = (
    <MinigameDialog
      active={activeGame}
      onClose={() => setActiveGame(null)}
      onReward={handleAfterReward}
      onReplay={handlePlayMinigame}
    />
  );

  // ---------- Giao diện VIP: bảng trò chơi có tiến trình ngày, thẻ bo góc ----------
  if (vip) {
    const pct = mgStatus.limit > 0 ? Math.round((mgStatus.used / mgStatus.limit) * 100) : 0;
    return (
      <>
        <VipPanel
          id="zpoint-minigames"
          tone="gold"
          icon={Gamepad2}
          title={
            <span className="flex flex-wrap items-center gap-2">
              Mini game kiếm Z-Point <VipBadge label="VIP" size="xs" />
            </span>
          }
          subtitle={`Chơi không giới hạn lượt. Mỗi lượt hợp lệ nhận tối thiểu 0.5 Ƶ, tối đa ${DAILY_MINIGAME_LIMIT} lần nhận/ngày; VIP cộng thêm 0.5 Ƶ mỗi lượt nhận thưởng.`}
          action={
            <span className="vip-status-pill is-gold">
              {user ? `Hôm nay đã nhận Ƶ ${mgStatus.used}/${mgStatus.limit} lần` : `Tối đa Ƶ ${mgStatus.limit} lần/ngày`}
            </span>
          }
        >
          {checkingStatus && !activeGame ? (
            <VipLoading label="Đang tải lượt chơi hôm nay..." rows={2} />
          ) : (
            <>
              <div className="vip-minigame-meter" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </div>
              <div className="vip-minigame-grid">
                {MINIGAMES.map((g) => {
                  const Icon =
                    g.id === "sokoban" ? Boxes : g.id === "2048" ? Hash : g.id === "memory" ? Brain : LayoutGrid;
                  const noReward = !!user && mgStatus.remaining <= 0;
                  const starting = startingGame === g.id;
                  return (
                    <article key={g.id} className="vip-minigame-card">
                      <div className="vip-minigame-headrow">
                        <span className="vip-minigame-icon" aria-hidden="true">
                          <Icon />
                        </span>
                        <div className="min-w-0">
                          <h3 className="vip-minigame-name">{g.name}</h3>
                          <p className="vip-minigame-desc">{g.desc}</p>
                        </div>
                      </div>
                      <p className="vip-minigame-metric">{g.metricLabel}</p>
                      <ul className="vip-minigame-rewards">
                        {minigameRewardLines(g, vipActive ? 0.5 : 0).map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                      <Button
                        onClick={() => handlePlayMinigame(g.id)}
                        disabled={!!startingGame}
                        className="vip-btn vip-btn-gold w-full"
                      >
                        {starting ? (
                          <>
                            <Loader2 className="animate-spin" aria-hidden="true" /> Đang mở...
                          </>
                        ) : !user ? (
                          <>
                            <Play aria-hidden="true" /> Đăng nhập để chơi
                          </>
                        ) : noReward ? (
                          <>
                            <Lock aria-hidden="true" /> Chơi tiếp (hết lượt nhận hôm nay)
                          </>
                        ) : (
                          <>
                            <Sparkles aria-hidden="true" /> Chơi ngay
                          </>
                        )}
                      </Button>
                    </article>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground mt-3">
Mỗi lượt chơi hợp lệ được cộng tối thiểu 0.5 Ƶ. Lượt quá ngắn hoặc đóng giữa chừng không tốn lần nhận Ƶ nào. Lượt mới mở lại lúc 00:00 giờ Việt Nam.
                Bảng xếp hạng của từng game nằm ngay trong cửa sổ chơi.
              </p>
            </>
          )}
        </VipPanel>
        {dialog}
      </>
    );
  }

  return (
    <>
      <div id="zpoint-minigames" className="glass-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-primary" />
            <h2 className="font-display font-bold text-lg">Mini game kiếm Z-Point</h2>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-warning/10 border border-warning/30 text-warning">
            {user ? `Hôm nay đã nhận Ƶ ${mgStatus.used}/${mgStatus.limit} lần` : `Tối đa Ƶ ${mgStatus.limit} lần/ngày`}
          </span>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Chơi không giới hạn lượt mỗi ngày. Chỉ lượt nhận được Ƶ mới tính 1 lần, tối đa {DAILY_MINIGAME_LIMIT} lần nhận/ngày.
          Mỗi lượt chơi hợp lệ tự cộng tối thiểu 0.5 Ƶ (tối đa 3 lần/ngày). Lượt quá ngắn không tốn lần nhận nào, chơi lại ngay được.
          Bấm Chơi để mở game, bảng xếp hạng của game nằm ngay bên cạnh.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          {MINIGAMES.map((g) => {
            const Icon =
              g.id === "sokoban" ? Boxes : g.id === "2048" ? Hash : g.id === "memory" ? Brain : LayoutGrid;
            const noReward = !!user && mgStatus.remaining <= 0;
            const starting = startingGame === g.id;
            return (
              <div key={g.id} className="rounded-xl border border-border/50 bg-secondary/25 p-4 flex flex-col">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-9 h-9 rounded-lg bg-warning/15 text-warning flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <h3 className="font-display font-bold">{g.name}</h3>
                </div>
                <p className="text-xs text-muted-foreground mb-2">{g.desc}</p>
                <p className="text-[11px] font-semibold text-foreground/80 mb-1">{g.metricLabel}</p>
                <ul className="text-[11px] text-muted-foreground space-y-0.5 mb-3">
                  {minigameRewardLines(g, vipActive ? 0.5 : 0).map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
                <Button
                  onClick={() => handlePlayMinigame(g.id)}
                  disabled={!!startingGame}
                  variant="default"
                  className="mt-auto h-10 w-full font-bold"
                >
                  {starting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang mở...
                    </>
                  ) : !user ? (
                    <>
                      <Play className="w-4 h-4 mr-2" /> Đăng nhập để chơi
                    </>
                  ) : noReward ? (
                    <>
                      <Lock className="w-4 h-4 mr-2" /> Chơi tiếp (hết lượt nhận hôm nay)
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" /> Chơi
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground mt-3">
          Mỗi lượt chơi hợp lệ được cộng tối thiểu 0.5 Ƶ. Lượt quá ngắn hoặc đóng giữa chừng không tốn lần nhận Ƶ nào. Lượt mới mở lại lúc 00:00 giờ Việt Nam.
        </p>
      </div>

      {dialog}
    </>
  );
}
