import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ChevronRight,
  Coins,
  Crown,
  Gamepad2,
  Home,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Swords,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useUserRole } from "@/hooks/useUserRole";
import { formatVND } from "@/data/discount";
import { formatZPoint } from "@/lib/zpoint";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { VipBadge } from "@/components/vip/ui";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { to: "/", label: "Tổng quan", icon: Home },
  { to: "/z-point", label: "Z-Point", icon: Sparkles },
  { to: "/my-robux-orders", label: "Đơn Robux", icon: ShoppingBag },
  { to: "/my-boosting-orders", label: "Đơn cày", icon: Swords },
  { to: "/transactions", label: "Giao dịch", icon: Receipt },
];

const MOBILE_BOTTOM = [
  { key: "home", label: "Trang chủ", icon: Home },
  { key: "card", label: "Nạp thẻ", icon: Wallet },
  { key: "robux", label: "Robux", icon: Coins },
  { key: "zpoint", label: "Z-Point", icon: Sparkles },
  { key: "settings", label: "Tài khoản", icon: Settings },
];

/** Cuộn tới một khu vực trên trang chủ, không đổi hash #vip. */
function useSectionJump() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (id: string) => {
      if (location.pathname === "/") {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
      }
      navigate("/", { state: { scrollTo: id } });
    },
    [location.pathname, navigate],
  );
}

// Thanh điều hướng cao cấp cho giao diện VIP (máy tính) + nút mở menu (điện thoại).
export function VipHeader() {
  const { user, profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin } = useUserRole();
  const location = useLocation();
  const navigate = useNavigate();
  const jump = useSectionJump();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search, location.key]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const handleSignOut = useCallback(async () => {
    setDrawerOpen(false);
    await signOut();
    navigate("/auth");
  }, [signOut, navigate]);

  const displayName = profile?.display_name || user?.email?.split("@")[0] || "Thành viên";
  const initial = useMemo(() => displayName.charAt(0).toUpperCase(), [displayName]);
  const zPoint = profile?.z_point ?? profile?.robux_balance ?? 0;

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <>
      <div className="vip-nav-shell">
        <div className="vip-nav-inner">
          <Link to="/" className="vip-brand" aria-label="ZendakaVN — Trang chủ">
            <span className="vip-brand-mark">
              <img src="/logo-80.webp" alt="" width="36" height="36" decoding="async" />
              <span className="vip-brand-crown" aria-hidden="true">
                <Crown />
              </span>
            </span>
            <span className="vip-brand-text">
              <span className="vip-brand-name">ZendakaVN</span>
              <span className="vip-brand-sub">Premium Store</span>
            </span>
          </Link>

          <nav className="vip-nav" aria-label="Điều hướng VIP">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn("vip-nav-link", isActive(item.to) && "is-active")}
                  aria-current={isActive(item.to) ? "page" : undefined}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="vip-nav-right">
            <button
              type="button"
              className="vip-theme-btn"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            >
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            {user ? (
              <>
                <div className="vip-wallet" aria-label="Số dư tài khoản">
                  <span className="vip-wallet-item">
                    <Wallet aria-hidden="true" />
                    <span>{formatVND(profile?.balance ?? 0)}</span>
                  </span>
                  <span className="vip-wallet-divider" aria-hidden="true" />
                  <span className="vip-wallet-item is-points">
                    <Coins aria-hidden="true" />
                    <span>{formatZPoint(zPoint)}</span>
                  </span>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="vip-account-trigger" aria-label="Mở menu tài khoản">
                      <span className="vip-avatar">{initial}</span>
                      <span className="vip-account-copy">
                        <span className="vip-account-name">{displayName}</span>
                        <span className="vip-account-tier">
                          <Crown aria-hidden="true" /> Thành viên VIP
                        </span>
                      </span>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64 mt-2 rounded-2xl">
                    <DropdownMenuLabel className="pb-3">
                      <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Tài khoản VIP</p>
                      <p className="font-bold truncate">{displayName}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <span className="rounded-xl bg-secondary/50 px-2.5 py-2">
                          <span className="block text-[10px] uppercase text-muted-foreground">Số dư</span>
                          <span className="text-xs font-black text-primary">{formatVND(profile?.balance ?? 0)}</span>
                        </span>
                        <span className="rounded-xl bg-secondary/50 px-2.5 py-2">
                          <span className="block text-[10px] uppercase text-muted-foreground">Z-Point</span>
                          <span className="text-xs font-black text-warning">{formatZPoint(zPoint)}</span>
                        </span>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {PRIMARY_NAV.slice(1).map((item) => (
                      <DropdownMenuItem
                        key={item.to}
                        onClick={() => navigate(item.to)}
                        className="cursor-pointer gap-2 py-2.5"
                      >
                        <item.icon className="w-4 h-4 text-muted-foreground" /> {item.label}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuItem
                      onClick={() => navigate("/settings")}
                      className="cursor-pointer gap-2 py-2.5"
                    >
                      <Settings className="w-4 h-4 text-muted-foreground" /> Cài đặt & VIP
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => navigate("/admin")}
                          className="cursor-pointer gap-2 py-2.5 font-bold text-warning focus:text-warning"
                        >
                          <Shield className="w-4 h-4" /> Quản trị (Admin)
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleSignOut}
                      className="cursor-pointer gap-2 py-2.5 text-destructive focus:text-destructive"
                    >
                      <LogOut className="w-4 h-4" /> Đăng xuất
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  className="vip-menu-btn"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Mở menu VIP"
                  aria-expanded={drawerOpen}
                  aria-controls="vip-mobile-drawer"
                >
                  <Menu aria-hidden="true" />
                </button>
              </>
            ) : (
              <button type="button" className="vip-btn vip-btn-gold" onClick={() => navigate("/auth")}>
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </div>

      {drawerOpen && (
        <div className="vip-drawer-layer" role="presentation">
          <button
            type="button"
            className="vip-drawer-backdrop"
            aria-label="Đóng menu"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            id="vip-mobile-drawer"
            className="vip-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menu VIP"
          >
            <div className="vip-drawer-head">
              <div className="vip-drawer-user">
                <span className="vip-avatar is-lg">{initial}</span>
                <div className="min-w-0">
                  <div className="vip-drawer-name">{displayName}</div>
                  <div className="vip-drawer-mail">{user?.email}</div>
                </div>
              </div>
              <button
                type="button"
                className="vip-menu-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label="Đóng menu"
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="vip-drawer-balances">
              <div className="vip-drawer-balance">
                <span className="vip-drawer-balance-label">
                  <Wallet aria-hidden="true" /> Số dư ví
                </span>
                <strong>{formatVND(profile?.balance ?? 0)}</strong>
              </div>
              <div className="vip-drawer-balance">
                <span className="vip-drawer-balance-label">
                  <Coins aria-hidden="true" /> Z-Point
                </span>
                <strong className="text-warning">{formatZPoint(zPoint)}</strong>
              </div>
            </div>

            <div className="vip-drawer-section">
              <span className="vip-drawer-label">Dịch vụ</span>
              <button type="button" className="vip-drawer-link" onClick={() => { setDrawerOpen(false); jump("card"); }}>
                <Wallet aria-hidden="true" /> Nạp thẻ <ChevronRight aria-hidden="true" />
              </button>
              <button type="button" className="vip-drawer-link" onClick={() => { setDrawerOpen(false); jump("robux"); }}>
                <Coins aria-hidden="true" /> Mua Robux <ChevronRight aria-hidden="true" />
              </button>
              <button type="button" className="vip-drawer-link" onClick={() => { setDrawerOpen(false); jump("boosting"); }}>
                <Swords aria-hidden="true" /> Cày game <ChevronRight aria-hidden="true" />
              </button>
              <button type="button" className="vip-drawer-link" onClick={() => { setDrawerOpen(false); jump("games"); }}>
                <Gamepad2 aria-hidden="true" /> Mini game Z-Point <ChevronRight aria-hidden="true" />
              </button>
            </div>

            <div className="vip-drawer-section">
              <span className="vip-drawer-label">Tài khoản</span>
              <Link to="/z-point" className="vip-drawer-link" onClick={() => setDrawerOpen(false)}>
                <Sparkles aria-hidden="true" /> Z-Point & điểm danh <ChevronRight aria-hidden="true" />
              </Link>
              <Link to="/my-robux-orders" className="vip-drawer-link" onClick={() => setDrawerOpen(false)}>
                <ShoppingBag aria-hidden="true" /> Đơn Robux <ChevronRight aria-hidden="true" />
              </Link>
              <Link to="/my-boosting-orders" className="vip-drawer-link" onClick={() => setDrawerOpen(false)}>
                <Swords aria-hidden="true" /> Đơn cày <ChevronRight aria-hidden="true" />
              </Link>
              <Link to="/transactions" className="vip-drawer-link" onClick={() => setDrawerOpen(false)}>
                <Receipt aria-hidden="true" /> Lịch sử giao dịch <ChevronRight aria-hidden="true" />
              </Link>
              <Link to="/settings" className="vip-drawer-link" onClick={() => setDrawerOpen(false)}>
                <Settings aria-hidden="true" /> Cài đặt & VIP <ChevronRight aria-hidden="true" />
              </Link>
              {isAdmin && (
                <Link to="/admin" className="vip-drawer-link is-admin" onClick={() => setDrawerOpen(false)}>
                  <Shield aria-hidden="true" /> Quản trị (Admin) <ChevronRight aria-hidden="true" />
                </Link>
              )}
            </div>

            <div className="vip-drawer-foot">
              <VipBadge label="ZendakaVN Premium" size="sm" />
              <button type="button" className="vip-drawer-signout" onClick={handleSignOut}>
                <LogOut aria-hidden="true" /> Đăng xuất
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

// Thanh điều hướng cố định ở đáy màn hình điện thoại: thao tác nhanh bằng ngón tay.
export function VipBottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const jump = useSectionJump();

  const onItem = (key: string) => {
    if (key === "home") navigate("/");
    else if (key === "zpoint") navigate("/z-point");
    else if (key === "settings") navigate("/settings");
    else jump(key);
  };

  const activeKey = () => {
    if (location.pathname === "/z-point") return "zpoint";
    if (location.pathname === "/settings") return "settings";
    if (location.pathname === "/") return "home";
    return "";
  };

  return (
    <nav className="vip-bottom-nav" aria-label="Điều hướng nhanh">
      {MOBILE_BOTTOM.map((item) => {
        const Icon = item.icon;
        const active = activeKey() === item.key;
        return (
          <button
            key={item.key}
            type="button"
            className={cn("vip-bottom-link", active && "is-active")}
            aria-current={active ? "page" : undefined}
            onClick={() => onItem(item.key)}
          >
            <span className="vip-bottom-icon">
              <Icon aria-hidden="true" />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
