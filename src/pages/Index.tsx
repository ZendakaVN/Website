import { Suspense, lazy } from "react";
import { AppShell } from "./AppShell";
import { Hero } from "@/components/Hero"; // Hero vẫn ở trong components
import { Skeleton } from "@/components/ui/skeleton";

const CardRecharge = lazy(() => import("@/components/CardRecharge").then(m => ({ default: m.CardRecharge })));
const RobuxShop = lazy(() => import("@/components/RobuxShop").then(m => ({ default: m.RobuxShop })));
const GamepassShop = lazy(() => import("@/components/GamepassShop").then(m => ({ default: m.GamepassShop })));
const BoostingZone = lazy(() => import("@/components/BoostingZone").then(m => ({ default: m.BoostingZone })));
const Leaderboard = lazy(() => import("@/components/Leaderboard").then(m => ({ default: m.Leaderboard })));
const TransactionHistory = lazy(() => import("@/components/TransactionHistory").then(m => ({ default: m.TransactionHistory })));

// Mini Game: chỉ giữ tiêu đề, bỏ phần nội dung bên dưới.
function MiniGameTitle() {
  return (
    <section id="games" className="container mx-auto px-4 py-10 sm:py-14">
      <div className="text-center">
        <h2 className="text-3xl sm:text-5xl font-display font-bold">
          Mini <span className="text-primary">Game</span>
        </h2>
      </div>
    </section>
  );
}

const Index = () => {
  return (
    <AppShell>
        <Hero />
        <Suspense fallback={<div className="container p-10"><Skeleton className="h-40 w-full" /></div>}>
          <CardRecharge />
          <RobuxShop />
          <GamepassShop />
          <BoostingZone />
          <MiniGameTitle />
        </Suspense>

        <section className="container mx-auto px-4 py-10 sm:py-14">
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <Leaderboard />
              <TransactionHistory />
            </Suspense>
          </div>
        </section>
    </AppShell>
  );
};

export default Index;
