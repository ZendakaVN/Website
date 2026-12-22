import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Flag, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MinigameProps } from "@/lib/minigames";

const SIZE = 4;

// Mỗi màn yêu cầu ghép được một ô mục tiêu. Màn mới bắt đầu với bảng mới, điểm cộng dồn.
const LEVELS = [
  { target: 32, name: "Ghép tới ô 32" },
  { target: 64, name: "Ghép tới ô 64" },
  { target: 128, name: "Ghép tới ô 128" },
];

type Grid = number[][];

function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
}

function cloneGrid(g: Grid): Grid {
  return g.map((r) => [...r]);
}

function addRandom(g: Grid): Grid {
  const empty: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (g[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return g;
  const next = cloneGrid(g);
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initialGrid(): Grid {
  return addRandom(addRandom(emptyGrid()));
}

function maxTile(g: Grid): number {
  let m = 0;
  for (const row of g) for (const v of row) if (v > m) m = v;
  return m;
}

function slideRow(row: number[]): { row: number[]; gained: number } {
  const vals = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < vals.length; i++) {
    if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
      const v = vals[i] * 2;
      out.push(v);
      gained += v;
      i++;
    } else {
      out.push(vals[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  return { row: out, gained };
}

const transpose = (m: Grid): Grid => m[0].map((_, c) => m.map((row) => row[c]));
const reverseRows = (m: Grid): Grid => m.map((row) => [...row].reverse());

type Dir = "left" | "right" | "up" | "down";

function moveGrid(g: Grid, dir: Dir): { grid: Grid; gained: number; moved: boolean } {
  let grid = cloneGrid(g);
  if (dir === "right") grid = reverseRows(grid);
  else if (dir === "up") grid = transpose(grid);
  else if (dir === "down") grid = reverseRows(transpose(grid));

  let gained = 0;
  let moved = false;
  grid = grid.map((row) => {
    const res = slideRow(row);
    gained += res.gained;
    if (res.row.some((v, i) => v !== row[i])) moved = true;
    return res.row;
  });

  if (dir === "right") grid = reverseRows(grid);
  else if (dir === "up") grid = transpose(grid);
  else if (dir === "down") grid = transpose(reverseRows(grid));

  return { grid, gained, moved };
}

function hasMoves(g: Grid): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (g[r][c] === 0) return true;
      if (c + 1 < SIZE && g[r][c] === g[r][c + 1]) return true;
      if (r + 1 < SIZE && g[r][c] === g[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_CLASS: Record<number, string> = {
  2: "bg-slate-200 text-slate-800",
  4: "bg-amber-100 text-amber-900",
  8: "bg-orange-300 text-orange-950",
  16: "bg-orange-400 text-white",
  32: "bg-orange-500 text-white",
  64: "bg-orange-600 text-white",
  128: "bg-yellow-300 text-yellow-950",
  256: "bg-yellow-400 text-yellow-950",
  512: "bg-yellow-500 text-yellow-950",
  1024: "bg-amber-400 text-amber-950",
  2048: "bg-amber-500 text-white",
};

function tileClass(v: number) {
  return TILE_CLASS[v] ?? "bg-fuchsia-500 text-white";
}

export default function Game2048({ onFinish, disabled }: MinigameProps) {
  const [grid, setGrid] = useState<Grid>(initialGrid);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef(Date.now());
  const doneRef = useRef(false);
  const gridRef = useRef<Grid>(grid);
  const scoreRef = useRef(0);
  const levelRef = useRef(0);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const finish = useCallback(
    (finalScore: number) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      onFinish(finalScore, Date.now() - startRef.current);
    },
    [onFinish]
  );

  const move = useCallback(
    (dir: Dir) => {
      if (doneRef.current || disabled) return;
      const res = moveGrid(gridRef.current, dir);
      if (!res.moved) return;

      const next = addRandom(res.grid);
      // Mỗi lần ghép được nhân đôi điểm để dễ đạt mốc thưởng hơn.
      const nextScore = scoreRef.current + res.gained * 2;
      scoreRef.current = nextScore;
      setScore(nextScore);

      const curLevel = levelRef.current;
      const cfg = LEVELS[curLevel];

      if (maxTile(next) >= cfg.target) {
        if (curLevel + 1 < LEVELS.length) {
          // Qua màn: bảng mới, điểm giữ nguyên.
          levelRef.current = curLevel + 1;
          setLevel(curLevel + 1);
          const fresh = initialGrid();
          gridRef.current = fresh;
          setGrid(fresh);
          return;
        }
        gridRef.current = next;
        setGrid(next);
        window.setTimeout(() => finish(nextScore), 0);
        return;
      }

      gridRef.current = next;
      setGrid(next);

      if (!hasMoves(next)) {
        // Hết nước đi: kết thúc và nhận thưởng.
        window.setTimeout(() => finish(nextScore), 0);
      }
    },
    [disabled, finish]
  );

  useEffect(() => {
    if (done || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
        a: "left",
        d: "right",
        w: "up",
        s: "down",
        A: "left",
        D: "right",
        W: "up",
        S: "down",
      };
      const dir = map[e.key];
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, done, disabled]);

  const reset = () => {
    if (doneRef.current || disabled) return;
    const fresh = initialGrid();
    gridRef.current = fresh;
    scoreRef.current = 0;
    levelRef.current = 0;
    setGrid(fresh);
    setScore(0);
    setLevel(0);
    startRef.current = Date.now();
  };

  const cfg = LEVELS[level];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-muted-foreground">
          Màn: <span className="text-foreground font-black">{level + 1}/{LEVELS.length}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Điểm: <span className="text-warning font-black">{score.toLocaleString("vi-VN")}</span>
        </span>
        <Button type="button" size="sm" variant="outline" onClick={reset} disabled={done || disabled}>
          <RotateCcw className="w-4 h-4 mr-1" /> Ván mới
        </Button>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">
        Màn {level + 1}: {cfg.name}
      </p>

      <div
        className="grid grid-cols-4 gap-1.5 w-full max-w-[320px] rounded-xl bg-slate-800/80 p-1.5 select-none touch-none"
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
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "right" : "left");
          else move(dy > 0 ? "down" : "up");
        }}
      >
        {grid.flatMap((row, r) =>
          row.map((v, c) => (
            <div
              key={`${r}-${c}`}
              className={`aspect-square rounded-lg flex items-center justify-center font-black ${
                v === 0 ? "bg-slate-700/60" : tileClass(v)
              } ${v >= 1024 ? "text-sm sm:text-base" : v >= 128 ? "text-base sm:text-lg" : "text-lg sm:text-xl"}`}
            >
              {v === 0 ? "" : v}
            </div>
          ))
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 w-full max-w-[210px]">
        <span />
        <Button type="button" size="sm" variant="outline" onClick={() => move("up")} disabled={done || disabled}>
          <ArrowUp className="w-5 h-5" />
        </Button>
        <span />
        <Button type="button" size="sm" variant="outline" onClick={() => move("left")} disabled={done || disabled}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => move("down")} disabled={done || disabled}>
          <ArrowDown className="w-5 h-5" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => move("right")} disabled={done || disabled}>
          <ArrowRight className="w-5 h-5" />
        </Button>
      </div>

      <Button type="button" size="sm" variant="secondary" onClick={() => finish(scoreRef.current)} disabled={done || disabled}>
        <Flag className="w-4 h-4 mr-1" /> Kết thúc & nhận thưởng
      </Button>
      <p className="text-[11px] text-muted-foreground text-center">
        Dùng mũi tên / WASD, nút bấm hoặc vuốt trên điện thoại. Ghép tới ô mục tiêu để qua màn. Mỗi lần ghép tính điểm gấp đôi. Hết nước đi sẽ tự kết thúc.
      </p>
    </div>
  );
}
