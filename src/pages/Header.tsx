import { useState, useEffect, useMemo, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Wallet, LogOut,
  Settings, ShoppingBag, Swords, Receipt, Shield, Sparkles, Crown
} from "lucide-react";
import { formatZPoint } from "@/lib/zpoint";
import { formatVND } from "@/data/discount";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { to: "/z-point", label: "Z-Point", icon: Sparkles },
  { to: "/my-robux-orders", label: "Đơn Robux", icon: ShoppingBag },
  { to: "/my-boosting-orders", label: "Đơn cày", icon: Swords },
  { to: "/transactions", label: "Lịch sử giao dịch", icon: Receipt },
];

export function Header() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { isAdmin } = useUserRole();
  const navigate = useNavigate();
  const location = useLocation();

  // Tự động cập nhật số dư khi có thay đổi trong Database (Realtime)
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`header-profile-${user.id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` }, 
        () => refreshProfile()
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user?.id, refreshProfile]);
  
  const handleSignOut = useCallback(async () => {
    await signOut();
    navigate("/auth");
  }, [signOut, navigate]);

  const userInitial = useMemo(() => (profile?.display_name ?? "U").charAt(0).toUpperCase(), [profile?.display_name]);
  // Chỉ dùng để hiển thị huy hiệu; quyền vào khu vực VIP do backend kiểm tra.
  const isVipActive = !!profile?.vip_until && new Date(profile.vip_until).getTime() > Date.now();

  return (
    <div className="h-20 w-full flex items-center">
      <div className="max-w-7xl mx-auto w-full px-4 flex items-center justify-between gap-4">
        
        {/* LEFT: Logo & Desktop Nav */}
        <div className="flex items-center gap-4 lg:gap-8">
          <Link to="/" className="flex items-center gap-2 group">
            <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-lg group-hover:scale-105 transition-transform border-2 border-white/10 bg-secondary">
              <img src="/logo-80.webp" alt="Logo" width={48} height={48} decoding="async" className="w-full h-full object-cover" />
            </div>
            <div className="hidden md:flex flex-col justify-center">
              <span className="text-[20.5px] font-display font-black uppercase tracking-tighter gradient-text block leading-none">ZendakaVN</span>
              <span className="text-[12.5px] text-muted-foreground font-medium uppercase tracking-widest leading-none mt-0.5">Roblox Store</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-1">
            {useMemo(() => NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "px-3 py-1.5 text-[13.5px] font-bold rounded-lg flex items-center gap-1.5 transition-all",
                  location.pathname === link.to 
                    ? "bg-primary/10 text-primary" 
                    : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                )}
              >
                <link.icon className="w-4.5 h-4.5" />
                {link.label}
              </Link>
            )), [location.pathname])}
          </nav>
        </div>

        {/* RIGHT: User Info & Mobile Menu */}
        <div className="flex items-center gap-2 sm:gap-4">
          {user ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2.5 sm:gap-3 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl border border-border/60 bg-secondary/30 hover:bg-secondary/60 transition-all outline-none">
                    <div className="flex flex-col items-end leading-tight min-w-0">
                      <span className="text-xs sm:text-sm font-bold text-foreground truncate max-w-[100px] sm:max-w-[140px] inline-flex items-center gap-1">
                        {profile?.display_name?.split(' ')[0]}
                        {isVipActive && (
                          <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-px rounded bg-gradient-gold text-background leading-none">
                            VIP
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-xs sm:text-[14px] font-bold text-primary whitespace-nowrap mt-0.5">
                        <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        {formatVND(profile?.balance ?? 0)}
                      </span>
                    </div>
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary/10 flex items-center justify-center text-xs sm:text-sm font-bold text-primary border border-primary/20 shrink-0">
                      {userInitial}
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 mt-2 rounded-xl shadow-xl border-border/40">
                  <DropdownMenuLabel className="pb-3">
                    <p className="text-xs text-muted-foreground font-medium">Tài khoản</p>
                    <p className="font-bold truncate">{profile?.display_name}</p>
                    <div className="mt-2 flex items-center justify-between p-2 rounded-lg bg-secondary/40">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">Số dư:</span>
                      <span className="text-xs font-black text-primary">{formatVND(profile?.balance ?? 0)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between p-2 rounded-lg bg-secondary/40">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">Z-Point:</span>
                      <span className="text-xs font-black text-warning">{formatZPoint(profile?.z_point ?? profile?.robux_balance ?? 0)}</span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {NAV_LINKS.map((link) => (
                    <DropdownMenuItem key={link.to} onClick={() => navigate(link.to)} className="cursor-pointer gap-2 py-2">
                      <link.icon className="w-4 h-4 text-muted-foreground" /> {link.label}
                    </DropdownMenuItem>
                  ))}
                  {isVipActive && (
                    <DropdownMenuItem onClick={() => navigate("/settings")} className="cursor-pointer gap-2 py-2 font-bold text-warning focus:text-warning">
                      <Crown className="w-4 h-4" /> Mua gói VIP
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => navigate("/settings")} className="cursor-pointer gap-2 py-2">
                    <Settings className="w-4 h-4 text-muted-foreground" /> Cài đặt
                  </DropdownMenuItem>
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => navigate("/admin")} className="cursor-pointer gap-2 py-2 text-warning font-bold focus:text-warning">
                        <Shield className="w-4 h-4" /> Quản trị (Admin)
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer gap-2 py-2 text-destructive focus:text-destructive">
                    <LogOut className="w-4 h-4" /> Đăng xuất
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button onClick={() => navigate("/auth")} size="sm" className="bg-gradient-primary shadow-lg font-bold px-5 h-9">
              Đăng nhập
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
