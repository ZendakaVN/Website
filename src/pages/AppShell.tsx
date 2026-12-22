import { ReactNode, useState, useEffect, useMemo, useRef, type RefObject } from "react";
import { Header } from "./Header";
import { useAuth } from "@/context/AuthContext";
import { Moon, Sun } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { TransactionTicker } from "./TransactionTicker";
import { isVideoBackgroundUrl, isAllowedBackgroundUrl } from "@/lib/backgroundUrl";
import { useVipTheme } from "@/context/VipThemeContext";
import { useTheme } from "@/context/ThemeContext";
import { VipHeader, VipBottomNav } from "@/components/vip/VipHeader";
import { VipBadge } from "@/components/vip/ui";

// Hook xử lý Parallax toàn cục
function useGlobalMouseParallax(intensity = 10, glowRef?: RefObject<HTMLDivElement | null>, enabled = true) {
  // isLowPower: thiết bị không có chuột (điện thoại, máy tính bảng) -> tắt hết hiệu ứng
  // Khởi tạo ngay từ lần vẽ đầu: tránh ảnh nền nháy phóng 1.05 rồi mới thu lại trên điện thoại.
  const [isLowPower, setIsLowPower] = useState(() => {
    if (typeof window === 'undefined') return false;
    const isTouchDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    return isTouchDevice || !canHover;
  });

  useEffect(() => {
    // Giao diện VIP / trang VIP dùng nền riêng nhẹ hơn: không chạy parallax hay đèn chuột.
    // (AppShell không vẽ phần tử đèn chuột khi premiumSurface bật nên không cần dọn gì.)
    if (!enabled) return;
    const isTouchDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    // Chỉ tắt khi thiết bị thật sự không có chuột (cảm ứng). Cửa sổ hẹp trên máy tính vẫn bật.
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (isTouchDevice || !canHover) {
      setIsLowPower(true);
      return;
    }

    // Mỗi lần chuột nhích là trình duyệt phải vẽ lại cả trang. Gom lại mỗi khung hình
    // một lần (requestAnimationFrame) để cuộn và di chuột nhẹ hơn.
    let frame = 0;
    let lastX = 0;
    let lastY = 0;
    const apply = () => {
      frame = 0;
      const centerX = window.innerWidth / 2;
      const centerY = window.innerHeight / 2;
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--parallax-x', `${-(lastX - centerX) / intensity}px`);
      rootStyle.setProperty('--parallax-y', `${-(lastY - centerY) / intensity}px`);
      // Đèn quanh chuột chỉ dịch chuyển bằng transform trên một lớp nhỏ riêng:
      // không đổi biến CSS toàn trang, không vẽ lại gradient toàn màn hình mỗi khung hình.
      const glow = glowRef?.current;
      if (glow) {
        glow.style.transform = `translate3d(${lastX}px, ${lastY}px, 0)`;
        glow.style.opacity = '1';
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      // Bỏ qua khi chuột gần như không đổi vị trí.
      if (Math.abs(e.clientX - lastX) < 1 && Math.abs(e.clientY - lastY) < 1) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(apply);
    };

    const handleMouseLeave = () => {
      const glow = glowRef?.current;
      if (glow) glow.style.opacity = '0';
    };

    // Đăng ký sự kiện vào window ngay khi component mount
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [intensity, glowRef, enabled]);

  return { isLowPower };
}

export function AppShell({ children, hideNav }: { children: ReactNode; hideNav?: boolean }) {
  const { profile } = useAuth();
  const { active: vipActive } = useVipTheme();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  // premiumSurface = đang bật giao diện VIP toàn site.
  // Khi đó dùng nền VIP nhẹ (không ảnh nền, không video, không parallax, không đèn chuột).
  const premiumSurface = vipActive;
  const glowRef = useRef<HTMLDivElement | null>(null);
  const { isLowPower } = useGlobalMouseParallax(20, glowRef, !premiumSurface);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    // Giao diện VIP dùng header cố định riêng, không cần trạng thái thu gọn header.
    // Bỏ hẳn listener cuộn để không ép React render lại theo từng khung hình cuộn.
    if (vipActive) return;
    let lastY = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      let next: boolean | null = null;
      if (currentY <= 40) next = false;
      else if (currentY > lastY + 4) next = true;
      else if (currentY < lastY - 4) next = false;
      lastY = currentY;
      if (next === null) return;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [vipActive]);

  // Đảm bảo lấy đúng background_url từ profile dù profile có thể đang load
  const rawUrl = profile?.background_url ?? null;
  // Security: Sanitize URL to prevent CSS injection (escaping quotes)
  // Chỉ hiển thị khi link đúng đuôi file ảnh/video cho phép. Link lạ trong database cũ bị bỏ qua.
  let backgroundUrl = typeof rawUrl === 'string' && rawUrl.trim() !== "" && isAllowedBackgroundUrl(rawUrl)
    ? rawUrl.trim().replace(/"/g, '%22').replace(/'/g, '%27')
    : null;

  // Hình nền do người dùng tự đặt (dùng cho cả giao diện VIP). Không áp dụng ảnh mặc định của theme thường.
  const vipBackgroundUrl = typeof rawUrl === "string" && rawUrl.trim() !== "" && isAllowedBackgroundUrl(rawUrl)
    ? rawUrl.trim().replace(/"/g, '%22').replace(/'/g, '%27')
    : null;
  const vipIsVideoBg = vipBackgroundUrl ? isVideoBackgroundUrl(vipBackgroundUrl) : false;

  // Hình nền mặc định theo theme khi người dùng chưa tự đặt (theme lấy theo máy lúc mới vào).
  if (!backgroundUrl) {
    if (theme === 'light') {
      backgroundUrl = "/backgrounds/light-default.webp";
    }
    if (theme === 'dark') {
      backgroundUrl = "/backgrounds/dark-default.webp";
    }
  }

  const hasBackground = !!backgroundUrl;
  const isVideoBg = isVideoBackgroundUrl(backgroundUrl);

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-clip">
      {/* Nút chuyển đổi giao diện cố định ở đáy màn hình.
          Giao diện VIP dùng nút riêng cùng vị trí (chỉ hiện trên máy tính);
          trên điện thoại VIP có nút Sáng/Tối trên header. */}
      {premiumSurface && !hideNav && (
        <button
          type="button"
          onClick={toggleTheme}
          className="vip-desktop-theme-toggle"
          aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
          title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
        >
          {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          <span>{theme === "dark" ? "Giao diện sáng" : "Giao diện tối"}</span>
        </button>
      )}
      {!premiumSurface && (
        <button 
          onClick={toggleTheme}
          className="fixed bottom-6 right-6 z-[100] w-12 h-12 flex items-center justify-center rounded-full bg-background/95 sm:bg-background/80 sm:backdrop-blur-xl border border-border shadow-2xl hover:scale-110 active:scale-95 transition-all group ring-1 ring-border/50"
          title={theme === 'dark' ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
        >
          {theme === 'dark' ? (
            <Moon className="w-5 h-5 text-primary group-hover:rotate-12 transition-transform" />
          ) : (
            <Sun className="w-4 h-4 text-warning group-hover:rotate-45 transition-transform" />
          )}
        </button>
      )}

      {/* CSS Override cho Light Mode - Giúp load nhanh và màu sắc dịu nhẹ */}
      <style>{`
        :root.light {
          --background: 210 40% 98.5%; /* Slate 50 pha chút xanh dịu */
          --foreground: 222 47% 5%; /* Làm đậm chữ chính để tăng độ sắc nét */
          --card: 210 40% 99%;
          --card-foreground: 222 47% 5%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 5%;
          --primary: 262 83% 58%;
          --primary-foreground: 210 40% 98%;
          --secondary: 210 40% 96.1%;
          --secondary-foreground: 222.2 47.4% 11.2%;
          --muted: 210 40% 96.1%;
          --muted-foreground: 220 15% 35%; /* Tăng độ tương phản cho các đoạn mô tả phụ */
          --accent: 210 40% 96.1%;
          --accent-foreground: 222.2 47.4% 11.2%;
          --border: 214.3 31.8% 91.4%;
          --input: 214.3 31.8% 91.4%;
          --ring: 262 83% 58%;
        }
        .light .glass-card {
          background: rgba(255, 255, 255, 0.92); /* Đủ đục để đọc rõ, không cần làm mờ nền phía sau */
          border-color: rgba(0, 0, 0, 0.05);
          box-shadow: 0 10px 30px -5px rgba(0, 0, 0, 0.04);
        }
        .light .ticker-card-bg {
          background: rgba(241, 245, 249, 0.8);
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
        }
      `}</style>

      {/* Lớp nền cố định cho toàn trang.
          Giao diện VIP dùng nền gradient tĩnh nhẹ: không ảnh người dùng, không video, không parallax. */}
      {premiumSurface ? (
        vipBackgroundUrl ? (
          <div className="vip-backdrop app-bg-fixed" aria-hidden="true">
            {vipIsVideoBg ? (
              <video
                key={vipBackgroundUrl}
                className="vip-backdrop-media"
                src={vipBackgroundUrl}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
              />
            ) : (
              <div
                className="vip-backdrop-media"
                style={{ backgroundImage: `url("${vipBackgroundUrl}")` }}
              />
            )}
            <span className="vip-backdrop-scrim" />
          </div>
        ) : null
      ) : (
      <div className={`fixed inset-x-0 top-0 app-bg-fixed -z-10 pointer-events-none overflow-hidden transition-colors duration-500 ${theme === 'dark' ? 'bg-[#0a0b14]' : 'bg-[#f8fafc]'}`}>
        {/* Lớp Gradient tĩnh (Không di chuyển để giảm tải GPU) */}
        <div 
          className="absolute inset-0 z-0 opacity-60"
          style={{ 
            backgroundImage: theme === 'dark' 
              ? `radial-gradient(circle at 50% 0%, #1e2a4a 0%, #0a0b14 100%)`
              : `radial-gradient(circle at 50% 0%, #e2e8f0 0%, #f8fafc 100%)`
          }} 
        />
        
        {/* Lớp Ảnh nền hoặc Video nền */}
        <div
          className={`absolute inset-0 transition-opacity duration-1000 ${hasBackground ? 'opacity-100' : 'opacity-0'}`}
          style={{ 
            transform: isLowPower ? 'none' : `translate3d(var(--parallax-x, 0), var(--parallax-y, 0), 0) scale(1.05)`,
            transition: isLowPower ? 'none' : 'transform 0.12s ease-out',
            // Chỉ giữ lớp riêng khi có hiệu ứng; điện thoại không cần và tốn bộ nhớ.
            willChange: isLowPower ? 'auto' : 'transform',
          }}
        >
          {hasBackground && (
            isVideoBg ? (
              <video
                key={backgroundUrl}
                src={backgroundUrl ?? undefined}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                className="w-full h-full object-cover"
              />
            ) : (
              <div 
                className="w-full h-full bg-cover bg-center bg-no-repeat"
                style={{ backgroundImage: `url("${backgroundUrl}")` }}
              />
            )
          )}
          <div className={`absolute inset-0 transition-colors duration-500 ${theme === 'dark' ? 'bg-black/60' : 'bg-white/40'}`} />
        </div>
      </div>
      )}

      {/* Đèn phát sáng nhỏ quanh chuột, nằm trên nội dung để luôn thấy được (chỉ trên máy tính có chuột) */}
      {!isLowPower && !premiumSurface && (
        <div
          ref={glowRef}
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[90] w-[140px] h-[140px] -ml-[70px] -mt-[70px]"
          style={{
            background: theme === 'dark'
              ? 'radial-gradient(circle 70px at center, rgba(150, 210, 255, 0.35) 0%, rgba(150, 210, 255, 0.10) 50%, transparent 72%)'
              : 'radial-gradient(circle 70px at center, rgba(70, 130, 255, 0.26) 0%, rgba(70, 130, 255, 0.08) 50%, transparent 72%)',
            opacity: 0,
            transform: 'translate3d(-500px, -500px, 0)',
            transition: 'opacity 0.4s ease',
            willChange: 'transform, opacity',
            // Bỏ mix-blend-mode: nó buộc trình duyệt trộn cả trang mỗi lần vẽ, gây giật khi cuộn.
          }}
        />
      )}

      {/* Unified Header & Ticker Block - Hợp nhất khung để tránh lỗi tràn icon/chữ */}
      {/* Điện thoại dùng nền đặc thay cho làm mờ: mờ phía sau header bắt máy vẽ lại liên tục khi cuộn. */}
      {!hideNav && vipActive && (
        <header className="vip-header-wrap">
          {/* Không render thanh ticker chạy chữ trong giao diện VIP: giảm tải vẽ lại liên tục ở header cố định. */}
          <VipHeader />
        </header>
      )}
      {!hideNav && !vipActive && (
        <header className="app-shell-header fixed top-0 left-0 right-0 z-[100] bg-background/95 sm:bg-background/80 sm:backdrop-blur-md border-b border-border/40 shadow-sm transition-all duration-300">
          <TransactionTicker />
          <div
            className={`transition-all duration-300 overflow-hidden ${
              isScrolled ? "max-h-0 opacity-0 pointer-events-none" : "max-h-24 opacity-100"
            }`}
          >
            <Header />
          </div>
        </header>
      )}

      <main className={`flex-1 relative z-10 ${!hideNav ? (vipActive ? "vip-shell-main" : "pt-[105px]") : ""}`}>
        {vipActive ? <div key={location.pathname} className="vip-route">{children}</div> : children}
      </main>
      {!hideNav && vipActive && <VipBottomNav />}
      {vipActive && (
        <footer className="vip-footer">
          <div className="vip-footer-inner">
            <div className="vip-footer-brand">
              <div className="flex items-center gap-2.5">
                <span className="vip-brand-mark"><img src="/logo-80.webp" alt="" width="40" height="40" loading="lazy" decoding="async" /></span>
                <span className="flex flex-col leading-none">
                  <span className="vip-brand-name">ZendakaVN</span>
                  <span className="vip-brand-sub">Premium Store</span>
                </span>
                <VipBadge label="VIP" size="xs" />
              </div>
              <p>Không gian mua sắm cao cấp dành cho thành viên VIP: nạp thẻ, Robux, cày game và Z-Point trong một trải nghiệm liền mạch.</p>
            </div>
            <nav className="vip-footer-links" aria-label="Liên kết chân trang">
              <Link to="/z-point">Z-Point & điểm danh</Link>
              <Link to="/transactions">Lịch sử giao dịch</Link>
              <Link to="/my-robux-orders">Đơn Robux</Link>
              <Link to="/my-boosting-orders">Đơn cày</Link>
              <Link to="/settings">Cài đặt & VIP</Link>
              <Link to="/account/PrivacyPolicy">Chính sách bảo mật</Link>
              <Link to="/account/TermsofService">Điều khoản sử dụng</Link>
            </nav>
          </div>
          <div className="vip-footer-bottom">
            <span>© {new Date().getFullYear()} Shop Zendaka — Nạp thẻ & Robux uy tín. Mọi giao dịch tự động 24/7.</span>
            <span>Thiết kế riêng cho thành viên VIP.</span>
          </div>
        </footer>
      )}
      <footer className={`${vipActive ? "hidden" : ""} border-t border-border/40 py-6 text-center text-xs text-muted-foreground`}>
        <p>© {new Date().getFullYear()} Shop Zendaka — Nạp thẻ & Robux uy tín. Mọi giao dịch tự động 24/7.</p>
        <div className="mt-2 flex items-center justify-center gap-4">
          <Link to="/account/PrivacyPolicy" className="hover:text-primary transition-colors font-semibold">
            Chính sách bảo mật
          </Link>
          <span className="opacity-40">·</span>
          <Link to="/account/TermsofService" className="hover:text-primary transition-colors font-semibold">
            Điều khoản sử dụng
          </Link>
        </div>
      </footer>
    </div>
  );
}
