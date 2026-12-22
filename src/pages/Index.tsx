import { Suspense, lazy, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Gamepad2, Sparkles, Trophy } from "lucide-react";
import { AppShell } from "./AppShell";
import { Hero } from "@/components/Hero"; // Hero vẫn ở trong components
import { Skeleton } from "@/components/ui/skeleton";
import { useVipTheme } from "@/context/VipThemeContext";
import {
  VipBenefits,
  VipExclusiveOffers,
  VipHero,
  VipQuickActions,
} from "@/components/vip/VipHome";
import { VipLoading, VipReveal, VipSectionTitle } from "@/components/vip/ui";

import { CardRecharge } from "@/components/CardRecharge";
const RobuxShop = lazy(() => import("@/components/RobuxShop").then(m => ({ default: m.RobuxShop })));
const GamepassShop = lazy(() => import("@/components/GamepassShop").then(m => ({ default: m.GamepassShop })));
const BoostingZone = lazy(() => import("@/components/BoostingZone").then(m => ({ default: m.BoostingZone })));
const Leaderboard = lazy(() => import("@/components/Leaderboard").then(m => ({ default: m.Leaderboard })));
const TransactionHistory = lazy(() => import("@/components/TransactionHistory").then(m => ({ default: m.TransactionHistory })));
const ZPointMinigames = lazy(() => import("@/components/minigames/ZPointMinigames").then(m => ({ default: m.ZPointMinigames })));

// Mini Game: dùng chung khu "Mini game kiếm Z-Point" với trang Z-Point.
// Khi bật giao diện VIP, tiêu đề và bố cục đổi sang hệ thống VIP.
function MiniGameSection() {
  const { active: vip } = useVipTheme();

  if (vip) {
    return (
      <section id="games" className="vip-block">
        <VipSectionTitle
          align="center"
          eyebrow="Chơi vui nhận Z-Point mỗi ngày"
          icon={Gamepad2}
          title="Mini"
          accent=" Game"
          description="Sokoban, 2048, Memory Sequence và Block Puzzle — nhận tối đa 3 lần Z-Point mỗi ngày."
        />
        <div className="max-w-4xl mx-auto">
          <Suspense fallback={<div className="vip-panel min-h-[260px]"><VipLoading rows={2} /></div>}>
            <ZPointMinigames />
          </Suspense>
        </div>
      </section>
    );
  }

  return (
    <section id="games" className="container mx-auto px-4 py-10 sm:py-14">
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-warning/10 border border-warning/30 text-xs font-semibold text-warning mb-3">
          <Sparkles className="w-3.5 h-3.5" /> Chơi vui nhận Z-Point mỗi ngày
        </div>
        <h2 className="text-3xl sm:text-5xl font-display font-bold mb-2">
          Mini <span className="text-primary">Game</span>
        </h2>
        <p className="text-muted-foreground text-sm sm:text-base">
          Sokoban, 2048, Memory Sequence và Block Puzzle — nhận tối đa 3 lần Z-Point mỗi ngày.
        </p>
      </div>
      <div className="max-w-3xl mx-auto">
        <Suspense fallback={<Skeleton className="h-64 min-h-[260px] w-full" />}>
          <ZPointMinigames />
        </Suspense>
      </div>
    </section>
  );
}

const Index = () => {
  const location = useLocation();
  const { active: vip } = useVipTheme();

  // Cuộn tới khu vực được yêu cầu (ví dụ từ trang VIP) sau khi các section lazy đã render.
  // #vip là dấu hiệu giao diện VIP trên URL, không phải id của một section.
  useEffect(() => {
    const hashTarget = location.hash && location.hash !== "#vip" ? location.hash.slice(1) : "";
    const target =
      (location.state as { scrollTo?: string } | null)?.scrollTo || hashTarget;
    if (!target) return;
    let cancelled = false;
    let attempts = 0;
    let timer = 0;
    const tryScroll = () => {
      if (cancelled) return;
      const el = document.getElementById(target);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (attempts < 30) {
        attempts += 1;
        timer = window.setTimeout(tryScroll, 100);
      }
    };
    timer = window.setTimeout(tryScroll, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [location.key, location.hash, location.state]);

  if (vip) {
    return (
      <AppShell>
        <VipHero />
        <VipQuickActions />
        <VipExclusiveOffers />

        <Suspense
          fallback={
            <div className="vip-page min-h-[2600px] sm:min-h-[2200px]">
              <VipLoading rows={3} />
            </div>
          }
        >
          <CardRecharge />
          <RobuxShop />
          <GamepassShop />
          <BoostingZone />
        </Suspense>

        <MiniGameSection />

        <VipBenefits />

        <VipReveal className="vip-block">
          <VipSectionTitle
            eyebrow="Cộng đồng ZendakaVN"
            icon={Trophy}
            title="Bảng xếp hạng &"
            accent=" dòng tiền"
            description="Những thành viên nạp nhiều nhất và các giao dịch mới nhất trên hệ thống."
          />
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            <Suspense fallback={<div className="vip-panel min-h-[320px]"><VipLoading rows={2} /></div>}>
              <Leaderboard />
              <TransactionHistory />
            </Suspense>
          </div>
        </VipReveal>
      </AppShell>
    );
  }

  return (
    <AppShell>
        <Hero />
        <Suspense
          fallback={
            <div className="container mx-auto px-4 py-10 space-y-6 min-h-[2600px] sm:min-h-[2200px]" aria-hidden="true">
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-72 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          }
        >
          <CardRecharge />
          <RobuxShop />
          <GamepassShop />
          <BoostingZone />
        </Suspense>

        <MiniGameSection />

        <section className="container mx-auto px-4 py-10 sm:py-14">
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            <Suspense fallback={<Skeleton className="h-64 min-h-[320px] w-full" />}>
              <Leaderboard />
              <TransactionHistory />
            </Suspense>
          </div>
        </section>
    </AppShell>
  );
};

export default Index;
