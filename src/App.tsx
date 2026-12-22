import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { VipThemeProvider } from "@/context/VipThemeContext";
import Index from "./pages/Index.tsx";

const Auth = lazy(() => import("./pages/Auth.tsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Transactions = lazy(() => import("./pages/Transactions.tsx"));
const ZPoint = lazy(() => import("./pages/ZPoint.tsx"));
const MyRobuxOrders = lazy(() => import("./pages/MyRobuxOrders.tsx"));
const MyBoostingOrders = lazy(() => import("./pages/MyBoostingOrders.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy.tsx"));
const TermsOfService = lazy(() => import("./pages/TermsOfService.tsx"));

const queryClient = new QueryClient();

// Chặn trang đăng nhập/đăng ký khi user đã đăng nhập
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <VipThemeProvider>
              <Suspense fallback={<div className="min-h-screen bg-background" aria-hidden="true" />}>
              <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/auth" element={<GuestOnly><Auth /></GuestOnly>} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/transactions" element={<Transactions />} />
                  <Route path="/z-point" element={<ZPoint />} />
                  <Route path="/my-robux-orders" element={<MyRobuxOrders />} />
                  <Route path="/my-boosting-orders" element={<MyBoostingOrders />} />
                  <Route path="/admin" element={<Admin />} />
                  <Route path="/account/PrivacyPolicy" element={<PrivacyPolicy />} />
                  <Route path="/account/TermsofService" element={<TermsOfService />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
            </VipThemeProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
