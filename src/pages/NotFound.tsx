import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Compass, Home, Sparkles } from "lucide-react";
import { AppShell } from "./AppShell";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipBadge } from "@/components/vip/ui";

const NotFound = () => {
  const location = useLocation();
  const { active: vip } = useVipTheme();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  if (vip) {
    return (
      <AppShell>
        <div className="vip-notfound">
          <div className="vip-notfound-card">
            <span className="vip-notfound-code" aria-hidden="true">404</span>
            <div className="flex justify-center mb-3">
              <VipBadge label="VIP Navigation" size="sm" />
            </div>
            <h1 className="vip-notfound-title">Trang này không có trong không gian VIP</h1>
            <p className="vip-notfound-desc">
              Đường dẫn bạn mở không tồn tại hoặc đã được chuyển đi. Hãy quay lại trang chủ để tiếp tục khám phá các
              dịch vụ dành cho thành viên VIP.
            </p>
            <div className="vip-notfound-actions">
              <Link to="/" className="vip-btn vip-btn-gold">
                <Home aria-hidden="true" /> Về trang chủ
              </Link>
              <Link to="/z-point" className="vip-btn vip-btn-ghost">
                <Sparkles aria-hidden="true" /> Khám phá Z-Point
              </Link>
            </div>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              Mã lỗi 404 · {location.pathname}
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Oops! Page not found</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
