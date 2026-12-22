import { useCallback, useEffect, useRef, useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MinigameProps } from "@/lib/minigames";

// 3 màn: bảng và mục tiêu điểm khác nhau.
const LEVELS = [
  { size: 6, target: 30, name: "Bảng 6×6 – mục tiêu 30 điểm" },
  { size: 7, target: 60, name: "Bảng 7×7 – mục tiêu 60 điểm" },
  { size: 8, target: 100, name: "Bảng 8×8 – mục tiêu 100 điểm" },
];

type Cell = [number, number];
interface Piece {
  cells: Cell[];
  color: number;
  w: number;
  h: number;
}

const RAW_SHAPES: { cells: Cell[]; color: number }[] = [
  { cells: [[0, 0]], color: 1 },
  { cells: [[0, 0], [0, 1]], color: 2 },
  { cells: [[0, 0], [1, 0]], color: 3 },
  { cells: [[0, 0], [0, 1], [0, 2]], color: 4 },
  { cells: [[0, 0], [1, 0], [2, 0]], color: 5 },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], color: 6 },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], color: 6 },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: 7 },
  { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], color: 8 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0]], color: 8 },
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: 8 },
  { cells: [[0, 2], [1, 0], [1, 1], [1, 2]], color: 8 },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], color: 9 },
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: 10 },
  { cells: [[0, 1], [1, 1], [2, 1], [2, 0]], color: 10 },
  { cells: [[0, 1], [0, 2], [1, 0], [1, 1]], color: 10 },
  { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], color: 10 },
];

const SHAPES: Piece[] = RAW_SHAPES.map(({ cells, color }) => ({
  cells,
  color,
  w: Math.max(...cells.map((c) => c[1])) + 1,
  h: Math.max(...cells.map((c) => c[0])) + 1,
}));

const COLORS: Record<number, string> = {
  1: "bg-rose-400",
  2: "bg-sky-400",
  3: "bg-emerald-400",
  4: "bg-amber-400",
  5: "bg-violet-400",
  6: "bg-cyan-400",
  7: "bg-orange-400",
  8: "bg-pink-400",
  9: "bg-lime-400",
  10: "bg-indigo-400",
};

type Grid = number[][];

function emptyGrid(size: number): Grid {
  return Array.from({ length: size }, () => Array<number>(size).fill(0));
}

function randomPieces(): (Piece | null)[] {
  return [0, 1, 2].map(() => SHAPES[Math.floor(Math.random() * SHAPES.length)]);
}

function canPlace(grid: Grid, piece: Piece, r: number, c: number, size: number): boolean {
  for (const [dr, dc] of piece.cells) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= size || nc >= size) return false;
    if (grid[nr][nc] !== 0) return false;
  }
  return true;
}

function canPlaceAny(grid: Grid, pieces: (Piece | null)[], size: number): boolean {
  for (const piece of pieces) {
    if (!piece) continue;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (canPlace(grid, piece, r, c, size)) return true;
      }
    }
  }
  return false;
}

interface DragState {
  index: number;
  piece: Piece;
  cell: number;
  x: number;
  y: number;
  over: { r: number; c: number } | null;
  valid: boolean;
  started: boolean;
}

export default function BlockPuzzle({ onFinish, disabled }: MinigameProps) {
  const [level, setLevel] = useState(0);
  const [grid, setGrid] = useState<Grid>(() => emptyGrid(LEVELS[0].size));
  const [pieces, setPieces] = useState<(Piece | null)[]>(randomPieces);
  const [score, setScore] = useState(0);
  const [levelScore, setLevelScore] = useState(0);
  const [done, setDone] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef(Date.now());
  const doneRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const size = LEVELS[level].size;

  const finish = useCallback(
    (finalScore: number) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      onFinish(finalScore, Date.now() - startRef.current);
    },
    [onFinish]
  );

  // Tính ô đích từ vị trí con trỏ, nâng lên 0.8 ô để ngón tay không che bảng.
  const computeOver = useCallback((x: number, y: number, piece: Piece, cell: number, boardSize: number) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return { over: null as { r: number; c: number } | null };
    const lift = cell * 0.8;
    const px = x;
    const py = y - lift;
    const colFloat = ((px - rect.left) / rect.width) * boardSize - piece.w / 2;
    const rowFloat = ((py - rect.top) / rect.height) * boardSize - piece.h / 2;
    const c = Math.round(colFloat);
    const r = Math.round(rowFloat);
    if (r < 0 || c < 0 || r >= boardSize || c >= boardSize) return { over: null };
    return { over: { r, c } };
  }, []);

  const endDrag = useCallback(
    (commit: boolean) => {
      const cur = dragRef.current;
      if (!cur) return;
      dragRef.current = null;
      pointerIdRef.current = null;
      setDrag(null);
      if (!commit || doneRef.current || disabled) return;

      const over = computeOver(cur.x, cur.y, cur.piece, cur.cell, size);
      if (!over.over || !canPlace(grid, cur.piece, over.over.r, over.over.c, size)) return;

      const { r, c } = over.over;
      const next = grid.map((row) => [...row]);
      for (const [dr, dc] of cur.piece.cells) next[r + dr][c + dc] = cur.piece.color;

      const fullRows: number[] = [];
      for (let rr = 0; rr < size; rr++) {
        if (next[rr].every((v) => v !== 0)) fullRows.push(rr);
      }
      const fullCols: number[] = [];
      for (let cc = 0; cc < size; cc++) {
        if (next.every((row) => row[cc] !== 0)) fullCols.push(cc);
      }
      for (const rr of fullRows) next[rr] = Array<number>(size).fill(0);
      for (const cc of fullCols) {
        for (let rr = 0; rr < size; rr++) next[rr][cc] = 0;
      }

      const lines = fullRows.length + fullCols.length;
      const gained = cur.piece.cells.length + lines * 20 + (lines > 1 ? (lines - 1) * 10 : 0);
      const nextScore = score + gained;
      const nextLevelScore = levelScore + gained;

      setGrid(next);
      setScore(nextScore);
      setLevelScore(nextLevelScore);

      const cfg = LEVELS[level];
      if (nextLevelScore >= cfg.target) {
        if (level + 1 < LEVELS.length) {
          // Qua màn: bảng mới, điểm tổng giữ nguyên.
          const nextLevel = level + 1;
          setLevel(nextLevel);
          setLevelScore(0);
          setGrid(emptyGrid(LEVELS[nextLevel].size));
          setPieces(randomPieces());
          return;
        }
        window.setTimeout(() => finish(nextScore), 0);
        return;
      }

      let nextPieces = pieces.map((p, i) => (i === cur.index ? null : p));
      if (nextPieces.every((p) => p === null)) nextPieces = randomPieces();
      setPieces(nextPieces);

      if (!canPlaceAny(next, nextPieces, size)) {
        window.setTimeout(() => finish(nextScore), 0);
      }
    },
    [computeOver, disabled, finish, grid, level, levelScore, pieces, score, size]
  );

  // Nghe di chuột / nhấc tay trong lúc kéo.
  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;
      const cur = dragRef.current;
      if (!cur) return;
      const over = computeOver(e.clientX, e.clientY, cur.piece, cur.cell, size);
      const valid = !!over.over && canPlace(grid, cur.piece, over.over.r, over.over.c, size);
      const next: DragState = {
        ...cur,
        x: e.clientX,
        y: e.clientY,
        over: over.over,
        valid,
        started: true,
      };
      dragRef.current = next;
      setDrag(next);
    };
    const onUp = (e: PointerEvent) => {
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;
      endDrag(true);
    };
    const onCancel = () => endDrag(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [drag?.index, computeOver, endDrag, grid, size]);

  const startDrag = (index: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (doneRef.current || disabled) return;
    const piece = pieces[index];
    if (!piece || dragRef.current) return;
    const rect = boardRef.current?.getBoundingClientRect();
    const cell = rect ? rect.width / size : 40;
    pointerIdRef.current = e.pointerId;
    const over = computeOver(e.clientX, e.clientY, piece, cell, size);
    const next: DragState = {
      index,
      piece,
      cell,
      x: e.clientX,
      y: e.clientY,
      over: over.over,
      valid: !!over.over && canPlace(grid, piece, over.over.r, over.over.c, size),
      started: false,
    };
    dragRef.current = next;
    setDrag(next);
    try {
      (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
    } catch {
      // Một số trình duyệt chặn chụp con trỏ: vẫn kéo bằng listener cửa sổ.
    }
  };

  const restart = () => {
    if (doneRef.current || disabled) return;
    setLevel(0);
    setGrid(emptyGrid(LEVELS[0].size));
    setPieces(randomPieces());
    setScore(0);
    setLevelScore(0);
    setDrag(null);
    dragRef.current = null;
    startRef.current = Date.now();
  };

  const previewCells = new Set<string>();
  if (drag?.over) {
    for (const [dr, dc] of drag.piece.cells) {
      previewCells.add(`${drag.over.r + dr},${drag.over.c + dc}`);
    }
  }

  const pieceShape = (piece: Piece, cellPx: number) => (
    <span
      className="grid gap-0.5 pointer-events-none"
      style={{ gridTemplateColumns: `repeat(${piece.w}, ${cellPx}px)` }}
    >
      {Array.from({ length: piece.h }).flatMap((_, r) =>
        Array.from({ length: piece.w }).map((__, c) => {
          const filled = piece.cells.some(([dr, dc]) => dr === r && dc === c);
          return (
            <span
              key={`${r}-${c}`}
              className={cn("rounded-[3px]", filled ? COLORS[piece.color] : "bg-transparent")}
              style={{ width: cellPx, height: cellPx }}
            />
          );
        })
      )}
    </span>
  );

  const cfg = LEVELS[level];

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold text-muted-foreground">
          Màn: <span className="text-foreground font-black">{level + 1}/{LEVELS.length}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Điểm: <span className="text-warning font-black">{score.toLocaleString("vi-VN")}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Mục tiêu màn: <span className="text-foreground font-black">{Math.min(levelScore, cfg.target)}/{cfg.target}</span>
        </span>
        <Button type="button" size="sm" variant="secondary" onClick={() => finish(score)} disabled={done || disabled}>
          <Flag className="w-4 h-4 mr-1" /> Kết thúc & nhận thưởng
        </Button>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">
        Màn {level + 1}: {cfg.name}
      </p>

      <div
        ref={boardRef}
        className="relative grid gap-1 w-full max-w-[330px] rounded-xl bg-slate-800/80 p-1.5 select-none touch-none"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {grid.flatMap((row, r) =>
          row.map((v, c) => {
            const inPreview = drag?.over && previewCells.has(`${r},${c}`);
            return (
              <div
                key={`${r}-${c}`}
                className={cn(
                  "aspect-square rounded-md transition-colors",
                  v !== 0
                    ? COLORS[v] ?? "bg-slate-400"
                    : inPreview
                    ? drag.valid
                      ? cn(COLORS[drag.piece.color], "ring-2 ring-emerald-300/90")
                      : "bg-rose-500/40 ring-1 ring-rose-400/70"
                    : "bg-slate-700/60"
                )}
              />
            );
          })
        )}
      </div>

      <div className="flex items-end justify-center gap-4 w-full max-w-[330px]">
        {pieces.map((piece, i) => {
          const isDragging = drag?.index === i;
          return (
            <button
              key={i}
              type="button"
              onPointerDown={(e) => piece && startDrag(i, e)}
              disabled={!piece || done || disabled || (drag !== null && drag.index !== i)}
              className={cn(
                "flex-1 min-h-[68px] rounded-xl border-2 p-2 flex items-center justify-center transition-all touch-none select-none",
                !piece
                  ? "border-dashed border-border/40 opacity-40"
                  : isDragging
                  ? "border-warning bg-warning/10 opacity-50"
                  : "border-border/50 bg-secondary/30 cursor-grab active:cursor-grabbing"
              )}
            >
              {piece && pieceShape(piece, 12)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={restart} disabled={done || disabled}>
          Ván mới
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground text-center">
        Giữ chuột hoặc ngón tay lên 1 khối rồi kéo vào bảng để đặt. Có 3 màn với bảng 6×6, 7×7, 8×8. Đạt mục tiêu điểm của màn để qua màn. Mỗi khối +số ô, mỗi hàng/cột xóa được +20 điểm.
      </p>

      {drag && (
        <div
          className="fixed z-[60] pointer-events-none"
          style={{
            left: drag.x - (drag.piece.w * drag.cell) / 2,
            top: drag.y - drag.cell * 0.8 - (drag.piece.h * drag.cell) / 2,
            opacity: drag.started ? 1 : 0,
          }}
        >
          {pieceShape(drag.piece, drag.cell)}
        </div>
      )}
    </div>
  );
}
