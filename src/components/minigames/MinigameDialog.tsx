import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { Loader2, RotateCcw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  callRpc,
  DAILY_MINIGAME_LIMIT,
  formatZReward,
  minigameInfo,
  minigameRewardLines,
  type MinigameId,
  type MinigameLeaderRow,
  type MinigameProps,
} from "@/lib/minigames";
import Sokoban from "./Sokoban";
import Game2048 from "./Game2048";
import MemorySequence from "./MemorySequence";
import BlockPuzzle from "./BlockPuzzle";

export interface ActiveMinigame {
  game: MinigameId;
  playId: string;
  remaining: number;
}

const GAME_COMPONENTS: Record<MinigameId, ComponentType<MinigameProps>> = {
  sokoban: Sokoban,
  "2048": Game2048,
  memory: MemorySequence,
  block: BlockPuzzle,
};

interface FinishResult {
  ok?: boolean;
  error?: string;
  reward?: number;
  expected_reward?: number;
  score?: number;
  remaining?: number;
  limit?: number;
  used?: number;
}

interface Props {
  active: ActiveMinigame | null;
  onClose: () => void;
  onReward: () => void;
  onReplay: (game: MinigameId) => Promise<void>;
}

export function MinigameDialog({ active, onClose, onReward, onReplay }: Props) {
  const { user, profile } = useAuth();
  const vipActive = !!profile?.vip_until && new Date(profile.vip_until).getTime() > Date.now();
  const [board, setBoard] = useState<MinigameLeaderRow[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [result, setResult] = useState<{ reward: number; expected: number; score: number; remaining: number } | null>(null);
  const submittingRef = useRef(false);

  const gameId = active?.game ?? null;
  const playId = active?.playId ?? null;

  const loadBoard = useCallback(async (game: MinigameId) => {
    setBoardLoading(true);
    try {
      const { data, error } = await callRpc<MinigameLeaderRow[]>("public_minigame_leaderboard", {
        p_game: game,
      });
      if (!error && Array.isArray(data)) setBoard(data);
    } finally {
      setBoardLoading(false);
    }
  }, []);

  // Mỗi lượt chơi mới: xóa kết quả cũ, tải bảng xếp hạng.
  useEffect(() => {
    if (!gameId || !playId) return;
    setResult(null);
    setSubmitting(false);
    setReplaying(false);
    submittingRef.current = false;
    loadBoard(gameId);
  }, [gameId, playId, loadBoard]);

  const handleFinish = async (score: number, durationMs: number) => {
    if (!active || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const { data, error } = await callRpc<FinishResult>("finish_minigame", {
        p_play_id: active.playId,
        p_score: Math.round(score),
        p_duration_ms: Math.round(durationMs),
      });
      if (error) {
        toast.error(`Không ghi được kết quả: ${error}`);
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }
      if (!data?.ok) {
        if (data?.error === "already_finished") {
          setResult({
            reward: data.reward ?? 0,
            expected: data.reward ?? 0,
            score: data.score ?? Math.round(score),
            remaining: data.remaining ?? 0,
          });
        } else {
          toast.error("Không ghi được kết quả mini game.");
        }
        return;
      }
      const reward = data.reward ?? 0;
      const expected = data.expected_reward ?? reward;
      setResult({
        reward,
        expected,
        score: data.score ?? Math.round(score),
        remaining: data.remaining ?? 0,
      });
      if (reward > 0) {
        toast.success(`Nhận ${formatZReward(reward)} Z-Point từ mini game!`);
      } else if (expected > 0) {
        toast.info(`Hôm nay bạn đã nhận đủ 3 lần Z-Point. Thành tích đạt ${formatZReward(expected)} nhưng không cộng thêm.`);
      } else {
        toast.info("Lượt chơi quá ngắn để nhận Z-Point (cần ít nhất 10 giây). Chơi lại được ngay, không tốn lượt nhận.");
      }
      loadBoard(active.game);
      onReward();
    } catch (e) {
      toast.error(`Không ghi được kết quả: ${(e as Error).message}`);
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReplay = async () => {
    if (!active || replaying) return;
    setReplaying(true);
    try {
      await onReplay(active.game);
    } finally {
      setReplaying(false);
    }
  };

  const info = gameId ? minigameInfo(gameId) : null;
  const GameComponent = gameId ? GAME_COMPONENTS[gameId] : null;
  const remaining = result ? result.remaining : active?.remaining ?? 0;

  return (
    <Dialog
      open={!!active}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-[calc(100vw-1.5rem)] sm:max-w-4xl max-h-[93vh] overflow-y-auto p-4 sm:p-6">
        {active && info && GameComponent && (
          <>
            <DialogHeader className="pr-8">
              <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl">
                <Trophy className="w-5 h-5 text-warning" /> {info.name}
              </DialogTitle>
              <DialogDescription>{info.desc}</DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
              {/* Cột trái: game hoặc kết quả */}
              <div className="min-w-0">
                {result ? (
                  <div className="rounded-xl border border-border/60 bg-secondary/30 p-5 flex flex-col items-center gap-3 text-center">
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Kết quả</p>
                    <p className="text-2xl font-display font-black text-warning">
                      {info.formatScore(result.score)}
                    </p>
                    <p className="text-lg font-bold">
                      {result.reward > 0 ? (
                        <>
                          Nhận được <span className="text-success">+{formatZReward(result.reward)}</span>
                        </>
                      ) : result.expected > 0 ? (
                        <>Thành tích đạt {formatZReward(result.expected)} nhưng hôm nay đã nhận đủ 3 lần.</>
                      ) : (
                        "Lượt chơi quá ngắn để nhận Z-Point (cần ít nhất 10 giây)."
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Hôm nay đã nhận Ƶ {DAILY_MINIGAME_LIMIT - remaining}/{DAILY_MINIGAME_LIMIT} lần. Vẫn chơi lại được thoải mái.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 mt-1">
                      <Button onClick={handleReplay} disabled={replaying} className="font-bold">
                          {replaying ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-1 animate-spin" /> Đang mở...
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-4 h-4 mr-1" /> Chơi lại
                            </>
                          )}
                        </Button>
                      <Button variant="outline" onClick={onClose} className="font-bold">
                        Đóng
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="relative">
                    <GameComponent
                      key={active.playId}
                      onFinish={handleFinish}
                      disabled={submitting}
                    />
                    {submitting && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                      </div>
                    )}
                  </div>
                )}
                {!result && (
                  <div className="mt-3 rounded-xl border border-border/60 bg-secondary/30 px-3 py-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Thưởng khi chơi
                    </p>
                    <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                      {minigameRewardLines(info, vipActive ? 0.5 : 0).map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Mỗi lượt chơi hợp lệ (từ 10 giây) được cộng tối thiểu 0.5 Ƶ; VIP cộng thêm 0.5 Ƶ mỗi lượt nhận thưởng.
                    </p>
                  </div>
                )}
                {!result && (
                  <p className="text-[11px] text-muted-foreground text-center mt-2">
                    Chơi không giới hạn. Hôm nay chỉ nhận Z-Point tối đa 3 lần.
                  </p>
                )}
              </div>

              {/* Cột phải: bảng xếp hạng của game */}
              <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Trophy className="w-4 h-4 text-warning" />
                  <p className="font-display font-bold text-sm">Bảng xếp hạng</p>
                </div>
                <p className="text-[11px] text-muted-foreground mb-3">{info.metricLabel}</p>
                {boardLoading ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-primary/60" />
                  </div>
                ) : board.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    Chưa có ai có thành tích. Hãy là người đầu tiên!
                  </p>
                ) : (
                  <div className="space-y-1">
                    {board.map((r, i) => (
                      <div
                        key={r.id}
                        className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${
                          r.id === user?.id
                            ? "bg-warning/15 border border-warning/50"
                            : i === 0
                            ? "bg-warning/10 border border-warning/25"
                            : "bg-background/40 border border-transparent"
                        }`}
                      >
                        <span
                          className={`w-5 text-center text-xs font-black ${
                            i === 0 ? "text-warning" : "text-muted-foreground"
                          }`}
                        >
                          {i + 1}
                        </span>
                        <span className="w-7 h-7 rounded-full overflow-hidden border border-border/60 bg-secondary shrink-0">
                          {r.background_url ? (
                            <img
                              src={r.background_url}
                              alt=""
                              width="28"
                              height="28"
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="w-full h-full flex items-center justify-center text-[10px] font-bold uppercase">
                              {(r.display_name || "?").charAt(0)}
                            </span>
                          )}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-xs font-semibold">{r.display_name}</span>
                          {r.is_vip && (
                            <span className="inline-block text-[9px] font-bold px-1 rounded bg-primary/15 text-primary mr-1">
                              VIP
                            </span>
                          )}
                          {r.is_auto && (
                            <span className="inline-block text-[9px] font-bold px-1 rounded bg-warning/15 text-warning">
                              Auto
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-black text-warning whitespace-nowrap">
                          {info.formatScore(r.score)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
