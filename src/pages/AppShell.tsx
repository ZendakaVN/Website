import { ReactNode, useState, useEffect, useMemo, useCallback } from "react";
import { Header } from "./Header";
import { useAuth } from "@/context/AuthContext";
import { Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { TransactionTicker } from "./TransactionTicker";
import { isVideoBackgroundUrl, isAllowedBackgroundUrl } from "@/lib/backgroundUrl";

// Hook xử lý Parallax toàn cục
function useGlobalMouseParallax(intensity = 10) {
  // isLowPower: thiết bị không có chuột (điện thoại, máy tính bảng) -> tắt hết hiệu ứng
  const [isLowPower, setIsLowPower] = useState(false);

  useEffect(() => {
    const isTouchDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    // Chỉ tắt khi thiết bị thật sự không có chuột (cảm ứng). Cửa sổ hẹp trên máy tính vẫn bật.
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (isTouchDevice || !canHover) {
      setIsLowPower(true);
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      // Sử dụng CSS Variables để tránh React re-render, giảm TBT đáng kể
      const centerX = window.innerWidth / 2;
      const centerY = window.innerHeight / 2;

      // Nền chạy ngược hướng chuột
      const moveX = -(e.clientX - centerX) / intensity;
      const moveY = -(e.clientY - centerY) / intensity;

      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--parallax-x', `${moveX}px`);
      rootStyle.setProperty('--parallax-y', `${moveY}px`);

      // Vị trí đèn phát sáng quanh chuột
      rootStyle.setProperty('--cursor-x', `${e.clientX}px`);
      rootStyle.setProperty('--cursor-y', `${e.clientY}px`);
      rootStyle.setProperty('--cursor-glow', '1');
    };

    const handleMouseLeave = () => {
      document.documentElement.style.setProperty('--cursor-glow', '0');
    };

    // Đăng ký sự kiện vào window ngay khi component mount
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [intensity]);

  return { isLowPower };
}

export function AppShell({ children, hideNav, forceTheme }: { children: ReactNode; hideNav?: boolean; forceTheme?: 'light' | 'dark' }) {
  const { profile } = useAuth();
  const { isLowPower } = useGlobalMouseParallax(10); 
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (forceTheme) return forceTheme;
    const saved = localStorage.getItem('theme');
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  });
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      if (currentY <= 40) {
        setIsScrolled(false);
      } else if (currentY > lastY + 4) {
        setIsScrolled(true);
      } else if (currentY < lastY - 4) {
        setIsScrolled(false);
      }
      lastY = currentY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  }, []);

  useEffect(() => {
    if (forceTheme) {
      setTheme(forceTheme);
    }
  }, [forceTheme]);

  // Cập nhật class vào thẻ html để Tailwind/CSS nhận diện
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
    if (!forceTheme) {
      localStorage.setItem('theme', theme);
    }
  }, [theme, forceTheme]);

  // Đảm bảo lấy đúng background_url từ profile dù profile có thể đang load
  const rawUrl = profile?.background_url ?? null;
  // Security: Sanitize URL to prevent CSS injection (escaping quotes)
  // Chỉ hiển thị khi link đúng đuôi file ảnh/video cho phép. Link lạ trong database cũ bị bỏ qua.
  let backgroundUrl = typeof rawUrl === 'string' && rawUrl.trim() !== "" && isAllowedBackgroundUrl(rawUrl)
    ? rawUrl.trim().replace(/"/g, '%22').replace(/'/g, '%27')
    : null;

  // Thiết lập hình nền mặc định cho Theme Light nếu người dùng chưa tự đổi
  if (!backgroundUrl && theme === 'light') {
    backgroundUrl = "https://haycafe.vn/wp-content/uploads/2021/12/Hinh-nen-mau-trang-dep.jpeg";
  }

  const hasBackground = !!backgroundUrl;
  const isVideoBg = isVideoBackgroundUrl(backgroundUrl);

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-clip">
      {/* Nút chuyển đổi giao diện cố định */}
      <button 
        onClick={toggleTheme}
        className="fixed bottom-6 right-6 z-[100] w-12 h-12 flex items-center justify-center rounded-full bg-background/80 backdrop-blur-xl border border-border shadow-2xl hover:scale-110 active:scale-95 transition-all group ring-1 ring-border/50"
        title={theme === 'dark' ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
      >
        {theme === 'dark' ? (
          <Moon className="w-5 h-5 text-primary group-hover:rotate-12 transition-transform" />
        ) : (
          <Sun className="w-4 h-4 text-warning group-hover:rotate-45 transition-transform" />
        )}
      </button>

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
          background: rgba(255, 255, 255, 0.85); /* Tăng độ đục để text nổi bật hơn trên nền sáng */
          border-color: rgba(0, 0, 0, 0.05);
          backdrop-filter: blur(12px);
          box-shadow: 0 10px 30px -5px rgba(0, 0, 0, 0.04);
        }
        .light .ticker-card-bg {
          background: rgba(241, 245, 249, 0.8);
          border-bottom: 1px solid rgba(0, 0, 0, 0.05);
        }
      `}</style>

      {/* Lớp nền Parallax cố định cho toàn trang */}
      <div className={`fixed inset-0 -z-10 pointer-events-none overflow-hidden transition-colors duration-500 ${theme === 'dark' ? 'bg-[#0a0b14]' : 'bg-[#f8fafc]'}`}>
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
            transform: isLowPower ? 'none' : `translate3d(var(--parallax-x, 0), var(--parallax-y, 0), 0) scale(1.15)`,
            transition: isLowPower ? 'none' : 'transform 0.12s ease-out',
            willChange: 'transform',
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

      {/* Đèn phát sáng nhỏ quanh chuột, nằm trên nội dung để luôn thấy được (chỉ trên máy tính có chuột) */}
      {!isLowPower && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[90]"
          style={{
            background: theme === 'dark'
              ? 'radial-gradient(circle 70px at var(--cursor-x, -500px) var(--cursor-y, -500px), rgba(150, 210, 255, 0.35) 0%, rgba(150, 210, 255, 0.10) 50%, transparent 72%)'
              : 'radial-gradient(circle 70px at var(--cursor-x, -500px) var(--cursor-y, -500px), rgba(70, 130, 255, 0.26) 0%, rgba(70, 130, 255, 0.08) 50%, transparent 72%)',
            opacity: 'var(--cursor-glow, 0)',
            transition: 'opacity 0.4s ease',
            mixBlendMode: theme === 'dark' ? 'screen' : 'normal',
          }}
        />
      )}

      {/* Unified Header & Ticker Block - Hợp nhất khung để tránh lỗi tràn icon/chữ */}
      {!hideNav && (
        <header className="fixed top-0 left-0 right-0 z-[100] backdrop-blur-md bg-background/80 border-b border-border/40 shadow-sm transition-all duration-300">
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

      <main className={`flex-1 relative z-10 ${!hideNav ? "pt-[105px]" : ""}`}>
        {children}
      </main>
      <footer className="border-t border-border/40 py-6 text-center text-xs text-muted-foreground">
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
