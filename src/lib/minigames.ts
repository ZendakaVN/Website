import { supabase } from "@/integrations/supabase/client";

export type MinigameId = "sokoban" | "2048" | "memory" | "block";

export interface MinigameProps {
  // Gọi 1 lần khi kết thúc ván: điểm (game điểm) và thời gian chơi (ms).
  onFinish: (score: number, durationMs: number) => void;
  disabled?: boolean;
}

export interface MinigameLeaderRow {
  id: string;
  display_name: string;
  background_url?: string | null;
  score: number;
  is_auto: boolean;
  is_vip?: boolean;
}

export interface MinigameStatus {
  used: number;
  limit: number;
  remaining: number;
  plays: { game: MinigameId; score: number | null; reward: number; finished: boolean }[];
}

export interface MinigameRewardTier {
  label: string;
  z: number;
}

export interface MinigameInfo {
  id: MinigameId;
  name: string;
  desc: string;
  metricLabel: string;
  rewardTiers: MinigameRewardTier[];
  rewards: string[];
  formatScore: (score: number) => string;
}

/** Danh sách dòng thưởng; cộng thêm 0.5 Ƶ cho VIP vào từng mốc. */
export function minigameRewardLines(info: MinigameInfo, vipBonus = 0) {
  return info.rewardTiers.map((t) => `${t.label}: ${t.z + vipBonus} Ƶ`);
}

// Số lần nhận Z-Point tối đa mỗi ngày (các lượt 0 Ƶ không tính).
// Chơi không bị giới hạn số lượt.
export const DAILY_MINIGAME_LIMIT = 3;

export function formatDuration(ms: number) {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `${s.toFixed(1)} giây`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m} phút ${r.toString().padStart(2, "0")} giây`;
}

export function formatZReward(value: number) {
  return `${(value ?? 0).toLocaleString("vi-VN")} Ƶ`;
}

const fmtPoints = (score: number) => `${Math.round(score).toLocaleString("vi-VN")} điểm`;

export const MINIGAMES: MinigameInfo[] = [
  {
    id: "sokoban",
    name: "Sokoban – Đẩy hộp",
    desc: "Đẩy hết hộp vào ô đích qua 4 màn khác nhau. Phá càng nhanh, thưởng càng cao.",
    metricLabel: "Bảng xếp hạng: thời gian phá đảo (thấp hơn tốt hơn)",
    rewardTiers: [
      { label: "Hoàn thành lượt chơi", z: 0.5 },
      { label: "Dưới 90 giây", z: 1 },
      { label: "Dưới 45 giây", z: 1.5 },
    ],
    rewards: ["Hoàn thành lượt chơi: 0.5 Ƶ", "Dưới 90 giây: 1 Ƶ", "Dưới 45 giây: 1.5 Ƶ"],
    formatScore: (score) => formatDuration(score),
  },
  {
    id: "2048",
    name: "2048 – Ghép số",
    desc: "Ghép các ô số giống nhau qua 3 màn (ô 32 → 64 → 128). Mỗi lần ghép tính điểm gấp đôi. Có thể kết thúc sớm để nhận thưởng.",
    metricLabel: "Bảng xếp hạng: điểm cao nhất",
    rewardTiers: [
      { label: "Hoàn thành lượt chơi", z: 0.5 },
      { label: "Từ 2.500 điểm", z: 1 },
      { label: "Từ 5.500 điểm", z: 1.5 },
    ],
    rewards: ["Hoàn thành lượt chơi: 0.5 Ƶ", "Từ 2.500 điểm: 1 Ƶ", "Từ 5.500 điểm: 1.5 Ƶ"],
    formatScore: fmtPoints,
  },
  {
    id: "memory",
    name: "Memory Sequence – Nhớ chuỗi",
    desc: "Nhớ thứ tự các ô sáng lên qua 3 màn (4 ô → 4 ô nhanh hơn → 6 ô). Chuỗi dài dần.",
    metricLabel: "Bảng xếp hạng: cấp cao nhất (độ dài chuỗi nhớ được)",
    rewardTiers: [
      { label: "Hoàn thành lượt chơi", z: 0.5 },
      { label: "Cấp 6 trở lên", z: 1 },
      { label: "Cấp 8 trở lên", z: 1.5 },
    ],
    rewards: ["Hoàn thành lượt chơi: 0.5 Ƶ", "Cấp 6 trở lên: 1 Ƶ", "Cấp 8 trở lên: 1.5 Ƶ"],
    formatScore: (score) => `Cấp ${Math.round(score)}`,
  },
  {
    id: "block",
    name: "Block Puzzle – Xếp khối",
    desc: "Kéo thả khối vào bảng qua 3 màn (6×6 → 7×7 → 8×8). Xếp đầy hàng hoặc cột để xóa và lấy điểm.",
    metricLabel: "Bảng xếp hạng: điểm cao nhất",
    rewardTiers: [
      { label: "Hoàn thành lượt chơi", z: 0.5 },
      { label: "Từ 250 điểm", z: 1 },
      { label: "Từ 450 điểm", z: 1.5 },
    ],
    rewards: ["Hoàn thành lượt chơi: 0.5 Ƶ", "Từ 250 điểm: 1 Ƶ", "Từ 450 điểm: 1.5 Ƶ"],
    formatScore: fmtPoints,
  },
];

export function minigameInfo(id: MinigameId) {
  return MINIGAMES.find((g) => g.id === id) ?? MINIGAMES[0];
}

// Gọi RPC và trả gọn { data, error } để không cần kiểu generated cho hàm mới.
// Phải giữ `this` của client: gọi rpc tách khỏi supabase sẽ lỗi 
// "Cannot read properties of undefined (reading 'rest')".
export async function callRpc<T>(fn: string, args?: Record<string, unknown>) {
  const res = await (
    supabase.rpc as unknown as (
      f: string,
      a?: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>
  ).call(supabase, fn, args ?? {});
  if (res.error) return { data: null as T | null, error: res.error.message };
  return { data: (res.data as T) ?? null, error: null as string | null };
}
