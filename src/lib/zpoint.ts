// Ký hiệu và cách hiển thị điểm Z-Point.
export const ZPOINT_SYMBOL = "Ƶ";

export function formatZPoint(value: number | null | undefined) {
  return `${ZPOINT_SYMBOL}${(value ?? 0).toLocaleString("vi-VN")}`;
}

// Thưởng điểm danh theo tuần: thứ 2 đến thứ 7 nhận 1, chủ nhật nhận 2.
// Giữ giống supabase/sql/daily_checkin.sql.
export const CHECKIN_REWARDS = [1, 1, 1, 1, 1, 1, 2]; // T2, T3, T4, T5, T6, T7, CN
export const WEEKDAY_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function checkinReward(date: Date) {
  return CHECKIN_REWARDS[(date.getDay() + 6) % 7];
}

// Gói auto điểm danh: 10.000₫ cho 1 năm.
export const AUTO_CHECKIN_PRICE = 10000;

// Gói VIP: 10.000₫ cho 1 tháng, bao gồm auto điểm danh và +0.5 Ƶ mỗi lần nhận thưởng.
export const VIP_CHECKIN_PRICE = 10000;
