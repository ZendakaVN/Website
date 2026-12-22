// Gói Robux chính thức đang bán trong RobuxShop (dùng chung với trang VIP).
export interface OfficialPackage {
  robux: number;
  priceVnd: number;
  badge?: string;
}

export const OFFICIAL_PACKAGES: OfficialPackage[] = [
  { robux: 55, priceVnd: 25000 },
  { robux: 80, priceVnd: 35000 },
  { robux: 145, priceVnd: 55000, badge: "Phổ biến" },
  { robux: 300, priceVnd: 105000, badge: "HOT" },
  { robux: 500, priceVnd: 150000 },
  { robux: 1000, priceVnd: 290000 },
  { robux: 2000, priceVnd: 570000 },
  { robux: 5250, priceVnd: 1410000 },
  { robux: 11000, priceVnd: 2810000 },
  { robux: 24000, priceVnd: 5610000 },
];
