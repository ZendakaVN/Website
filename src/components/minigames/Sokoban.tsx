import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration, type MinigameProps } from "@/lib/minigames";

// Bản đồ: # tường, . đích, $ hộp, @ người chơi, * hộp trên đích, + người trên đích.
// 4 màn khác nhau, khó dần.
const LEVELS: { name: string; map: string[] }[] = [
  {
    name: "Khởi động – 1 hộp",
    map: [
      "#########",
      "#       #",
      "#  @$.  #",
      "#       #",
      "#       #",
      "#########",
    ],
  },
  {
    name: "Hai lối – 2 hộp",
    map: [
      "#########",
      "#   #   #",
      "# @ $ . #",
      "#       #",
      "#   $ . #",
      "#       #",
      "#########",
    ],
  },
  {
    name: "Ba hộp",
    map: [
      "##########",
      "#        #",
      "#  .  .  #",
      "#  $  $  #",
      "#   @    #",
      "#  $  .  #",
      "#        #",
      "##########",
    ],
  },
  {
    name: "Bốn hộp đối xứng",
    map: [
      "##########",
      "#        #",
      "#  .  .  #",
      "#  $  $  #",
      "#  @     #",
      "#  $  $  #",
      "#  .  .  #",
      "#        #",
      "##########",
    ],
  },
];

const cellKey = (r: number, c: number) => `${r},${c}`;

function parseLevel(map: string[]) {
  const walls = new Set<string>();
  const goals = new Set<string>();
  const boxes: string[] = [];
  let player: [number, number] = [1, 1];
  map.forEach((row, r) => {
    row.split("").forEach((ch, c) => {
      if (ch === "#") walls.add(cellKey(r, c));
      else if (ch === ".") goals.add(cellKey(r, c));
      else if (ch === "$") boxes.push(cellKey(r, c));
      else if (ch === "*") {
        boxes.push(cellKey(r, c));
        goals.add(cellKey(r, c));
      } else if (ch === "@") player = [r, c];
      else if (ch === "+") {
        player = [r, c];
        goals.add(cellKey(r, c));
      }
    });
  });
  return { rows: map.length, cols: map[0].length, walls, goals, boxes, player };
}

const PARSED = LEVELS.map((l) => parseLevel(l.map));

interface BoardState {
  player: [number, number];
  boxes: string[];
  moves: number;
}

function initialState(level: number): BoardState {
  const p = PARSED[level];
  return { player: p.player, boxes: p.boxes, moves: 0 };
}

export default function Sokoban({ onFinish, disabled }: MinigameProps) {
  const [level, setLevel] = useState(0);
  const [states, setStates] = useState<BoardState[]>([initialState(0)]);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef(Date.now());
  const doneRef = useRef(false);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const current = states[states.length - 1];
  const parsed = PARSED[level];

  // Đồng hồ chạy tổng thời gian cả 4 màn.
  useEffect(() => {
    if (done || disabled) return;
    const t = window.setInterval(() => setElapsed(Date.now() - startRef.current), 100);
    return () => window.clearInterval(t);
  }, [done, disabled]);

  // Thắng màn khi mọi hộp đứng trên ô đích.
  useEffect(() => {
    if (doneRef.current || disabled) return;
    if (current.boxes.length === 0 || !current.boxes.every((b) => parsed.goals.has(b))) return;

    if (level + 1 < LEVELS.length) {
      const t = window.setTimeout(() => {
        if (doneRef.current) return;
        const nextLevel = level + 1;
        setLevel(nextLevel);
        setStates([initialState(nextLevel)]);
      }, 500);
      return () => window.clearTimeout(t);
    }

    const ms = Date.now() - startRef.current;
    doneRef.current = true;
    setElapsed(ms);
    setDone(true);
    onFinish(0, ms);
  }, [current, level, parsed, disabled, onFinish]);

  const move = useCallback(
    (dr: number, dc: number) => {
      if (doneRef.current || disabled) return;
      setStates((prev) => {
        const cur = prev[prev.length - 1];
        const [pr, pc] = cur.player;
        const nr = pr + dr;
        const nc = pc + dc;
        const nk = cellKey(nr, nc);
        if (parsed.walls.has(nk)) return prev;
        let boxes = cur.boxes;
        if (boxes.includes(nk)) {
          const bk = cellKey(nr + dr, nc + dc);
          if (parsed.walls.has(bk) || boxes.includes(bk)) return prev;
          boxes = boxes.map((b) => (b === nk ? bk : b));
        }
        return [...prev, { player: [nr, nc], boxes, moves: cur.moves + 1 }];
      });
    },
    [disabled, parsed]
  );

  // Bàn phím: mũi tên hoặc WASD.
  useEffect(() => {
    if (done || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
        w: [-1, 0],
        s: [1, 0],
        a: [0, -1],
        d: [0, 1],
        W: [-1, 0],
        S: [1, 0],
        A: [0, -1],
        D: [0, 1],
      };
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      move(dir[0], dir[1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, done, disabled]);

  const undo = () => {
    if (doneRef.current || disabled) return;
    setStates((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const reset = () => {
    if (doneRef.current || disabled) return;
    setStates([initialState(level)]);
  };

  const boxSet = new Set(current.boxes);
  const [pr, pc] = current.player;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-muted-foreground">
          Màn: <span className="text-foreground font-black">{level + 1}/{LEVELS.length}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Thời gian: <span className="text-warning font-black">{formatDuration(elapsed)}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Nước đi: <span className="text-foreground font-black">{current.moves}</span>
        </span>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">
        Màn {level + 1}: {LEVELS[level].name}
      </p>

      <div
        className="grid w-full max-w-[330px] rounded-xl overflow-hidden border-2 border-border/70 bg-slate-900/60 select-none touch-none"
        style={{ gridTemplateColumns: `repeat(${parsed.cols}, minmax(0, 1fr))` }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const s = touchRef.current;
          touchRef.current = null;
          if (!s) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
          else move(dy > 0 ? 1 : -1, 0);
        }}
      >
        {Array.from({ length: parsed.rows }).flatMap((_, r) =>
          Array.from({ length: parsed.cols }).map((__, c) => {
            const k = cellKey(r, c);
            const isWall = parsed.walls.has(k);
            const isGoal = parsed.goals.has(k);
            const hasBox = boxSet.has(k);
            const hasPlayer = pr === r && pc === c;
            return (
              <div
                key={k}
                className={`relative aspect-square flex items-center justify-center ${
                  isWall
                    ? "bg-slate-700"
                    : isGoal
                    ? "bg-amber-500/15"
                    : "bg-slate-800/80"
                } ${!isWall ? "border border-slate-700/40" : ""}`}
              >
                {isGoal && !hasBox && (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/90" />
                )}
                {hasBox && (
                  <span
                    className={`w-[78%] h-[78%] rounded-md border-2 flex items-center justify-center text-[10px] font-black ${
                      isGoal
                        ? "bg-emerald-400 border-emerald-200 text-emerald-900"
                        : "bg-amber-400 border-amber-200 text-amber-900"
                    }`}
                  >
                    📦
                  </span>
                )}
                {hasPlayer && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-[72%] h-[72%] rounded-full bg-sky-400 border-2 border-sky-200 shadow flex items-center justify-center text-[12px]">
                      🙂
                    </span>
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 w-full max-w-[210px]">
        <span />
        <Button type="button" size="sm" variant="outline" onClick={() => move(-1, 0)} disabled={done || disabled}>
          <ArrowUp className="w-5 h-5" />
        </Button>
        <span />
        <Button type="button" size="sm" variant="outline" onClick={() => move(0, -1)} disabled={done || disabled}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => move(1, 0)} disabled={done || disabled}>
          <ArrowDown className="w-5 h-5" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => move(0, 1)} disabled={done || disabled}>
          <ArrowRight className="w-5 h-5" />
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={undo}
          disabled={done || disabled || states.length <= 1}
        >
          <Undo2 className="w-4 h-4 mr-1" /> Hoàn tác
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={reset} disabled={done || disabled}>
          <RotateCcw className="w-4 h-4 mr-1" /> Chơi lại màn
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground text-center">
        Máy tính: dùng mũi tên / WASD. Điện thoại: vuốt tay trên bàn chơi theo hướng muốn đi (hoặc bấm nút). Đẩy hết 📦 vào chấm vàng để qua màn. Có 4 màn, thời gian tính tổng cả 4 màn.
      </p>
    </div>
  );
}
