import { useCallback, useEffect, useRef, useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MinigameProps } from "@/lib/minigames";

type Phase = "show" | "between" | "input" | "over";

interface MemLevel {
  pads: number;
  speed: number;
  start: number;
  target: number;
  name: string;
}

// 3 màn khác nhau: 4 ô thường, 4 ô nhanh, 6 ô.
const LEVELS: MemLevel[] = [
  { pads: 4, speed: 700, start: 2, target: 4, name: "4 ô – tốc độ thường" },
  { pads: 4, speed: 470, start: 3, target: 6, name: "4 ô – tốc độ nhanh" },
  { pads: 6, speed: 600, start: 4, target: 8, name: "6 ô màu – khó nhất" },
];

const PAD_BASE = [
  "bg-rose-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-violet-500",
  "bg-cyan-500",
];
const PAD_LIGHT = [
  "bg-rose-300",
  "bg-sky-300",
  "bg-emerald-300",
  "bg-amber-300",
  "bg-violet-300",
  "bg-cyan-300",
];
const PAD_LABEL = ["Đỏ", "Xanh dương", "Xanh lá", "Vàng", "Tím", "Xanh ngọc"];

const randPad = (count: number) => Math.floor(Math.random() * count);

export default function MemorySequence({ onFinish, disabled }: MinigameProps) {
  const [level, setLevel] = useState(0);
  const [seq, setSeq] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>("show");
  const [active, setActive] = useState<number | null>(null);
  const [inputLen, setInputLen] = useState(0);
  const [best, setBest] = useState(0);

  const completedRef = useRef(0);
  const doneRef = useRef(false);
  const startRef = useRef(Date.now());
  const showTimersRef = useRef<number[]>([]);
  const actTimersRef = useRef<number[]>([]);

  const clearShowTimers = () => {
    showTimersRef.current.forEach((t) => window.clearTimeout(t));
    showTimersRef.current = [];
  };
  const clearActTimers = () => {
    actTimersRef.current.forEach((t) => window.clearTimeout(t));
    actTimersRef.current = [];
  };

  const beginLevel = useCallback((lv: number) => {
    const cfg = LEVELS[lv];
    setSeq(Array.from({ length: cfg.start }, () => randPad(cfg.pads)));
    setInputLen(0);
    setActive(null);
    setPhase("show");
  }, []);

  // Bắt đầu ván khi mở: vào màn 1.
  useEffect(() => {
    beginLevel(0);
    return () => {
      clearShowTimers();
      clearActTimers();
    };
  }, [beginLevel]);

  // Phát chuỗi: lần lượt sáng từng ô theo tốc độ của màn.
  useEffect(() => {
    if (phase !== "show" || seq.length === 0 || disabled) return;
    clearShowTimers();
    const cfg = LEVELS[level];
    const step = cfg.speed;
    const flash = Math.max(240, Math.round(step * 0.62));
    seq.forEach((pad, i) => {
      const t1 = window.setTimeout(() => setActive(pad), 520 + i * step);
      const t2 = window.setTimeout(() => setActive(null), 520 + i * step + flash);
      showTimersRef.current.push(t1, t2);
    });
    const t3 = window.setTimeout(() => {
      setActive(null);
      setPhase("input");
    }, 520 + seq.length * step + 60);
    showTimersRef.current.push(t3);
    return clearShowTimers;
  }, [phase, seq, level, disabled]);

  const startRound = useCallback((prev: number[], lv: number) => {
    const cfg = LEVELS[lv];
    const next =
      prev.length === 0
        ? Array.from({ length: cfg.start }, () => randPad(cfg.pads))
        : [...prev, randPad(cfg.pads)];
    setSeq(next);
    setInputLen(0);
    setActive(null);
    setPhase("show");
  }, []);

  const finishNow = () => {
    if (doneRef.current || disabled) return;
    doneRef.current = true;
    clearShowTimers();
    clearActTimers();
    setActive(null);
    setPhase("over");
    onFinish(completedRef.current, Date.now() - startRef.current);
  };

  const handlePad = (pad: number) => {
    if (phase !== "input" || doneRef.current || disabled) return;

    if (pad !== seq[inputLen]) {
      // Sai: kết thúc, điểm = độ dài chuỗi dài nhất đã nhớ đúng.
      doneRef.current = true;
      clearActTimers();
      setActive(null);
      setPhase("over");
      onFinish(completedRef.current, Date.now() - startRef.current);
      return;
    }

    setActive(pad);
    const t = window.setTimeout(() => setActive(null), 170);
    actTimersRef.current.push(t);

    if (inputLen + 1 >= seq.length) {
      const newBest = Math.max(completedRef.current, seq.length);
      completedRef.current = newBest;
      setBest(newBest);
      setInputLen(seq.length);
      setPhase("between");

      const cfg = LEVELS[level];
      const curSeq = seq;

      if (seq.length >= cfg.target) {
        if (level + 1 < LEVELS.length) {
          // Qua màn: sang màn kế tiếp với luật mới.
          const nextLv = level + 1;
          const t2 = window.setTimeout(() => {
            if (doneRef.current) return;
            setLevel(nextLv);
            beginLevel(nextLv);
          }, 800);
          actTimersRef.current.push(t2);
        } else {
          // Hoàn thành màn cuối: tự kết thúc và nhận thưởng.
          const ms = Date.now() - startRef.current;
          const t2 = window.setTimeout(() => {
            if (doneRef.current) return;
            doneRef.current = true;
            setPhase("over");
            onFinish(newBest, ms);
          }, 600);
          actTimersRef.current.push(t2);
        }
      } else {
        // Trong cùng màn: chuỗi dài thêm 1 ô.
        const t2 = window.setTimeout(() => {
          if (doneRef.current) return;
          startRound(curSeq, level);
        }, 650);
        actTimersRef.current.push(t2);
      }
      return;
    }

    setInputLen(inputLen + 1);
  };

  const cfg = LEVELS[level];
  const padCount = cfg.pads;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-muted-foreground">
          Màn: <span className="text-foreground font-black">{level + 1}/{LEVELS.length}</span>
        </span>
        <span className="font-semibold text-muted-foreground">
          Cấp cao nhất: <span className="text-warning font-black">{best}</span>
        </span>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">
        Màn {level + 1}: {cfg.name} · cần nhớ chuỗi dài {cfg.target}
      </p>
      <span className="text-xs font-semibold text-muted-foreground">
        {phase === "show" && "Đang xem chuỗi..."}
        {phase === "input" && `Nhập lại chuỗi (${inputLen}/${seq.length})`}
        {phase === "between" && "Đúng rồi! Chuẩn bị chuỗi mới..."}
        {phase === "over" && "Kết thúc"}
      </span>

      <div
        className={`grid ${
          padCount > 4 ? "grid-cols-3" : "grid-cols-2"
        } gap-3 w-full max-w-[300px]`}
      >
        {Array.from({ length: padCount }).map((_, pad) => (
          <button
            key={pad}
            type="button"
            aria-label={PAD_LABEL[pad]}
            onPointerDown={() => handlePad(pad)}
            disabled={phase !== "input" || disabled}
            className={`aspect-square rounded-2xl border-2 border-white/10 transition-all select-none touch-none ${
              active === pad ? `${PAD_LIGHT[pad]} scale-95 brightness-125` : PAD_BASE[pad]
            } ${phase !== "input" ? "opacity-80" : "active:scale-95"} disabled:cursor-default`}
          />
        ))}
      </div>

      <Button type="button" size="sm" variant="secondary" onClick={finishNow} disabled={doneRef.current || disabled}>
        <Flag className="w-4 h-4 mr-1" /> Kết thúc & nhận thưởng
      </Button>
      <p className="text-[11px] text-muted-foreground text-center">
        Nhìn các ô sáng lên theo thứ tự, rồi bấm lại đúng thứ tự đó. Nhớ đúng hết chuỗi là qua màn. Sai 1 ô là kết thúc, điểm tính theo cấp cao nhất đã nhớ đúng. Có thể bấm Kết thúc & nhận thưởng bất cứ lúc nào.
      </p>
    </div>
  );
}
