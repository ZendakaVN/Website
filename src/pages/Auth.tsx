import { useState, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { AppShell } from "./AppShell";
import { authSchema } from "@/components/ui/auth";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { errorMessage } from "@/lib/error";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipBadge } from "@/components/vip/ui";
import { Crown, ShieldCheck, Sparkles, Wallet, Zap } from "lucide-react";

export default function Auth() {
  const { active: vip } = useVipTheme();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", displayName: "" });
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const navigate = useNavigate();

  const signInWithGoogle = useCallback(async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }, []);

  const signInWithFacebook = useCallback(async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'facebook',
        options: {
          redirectTo: window.location.origin,
          scopes: 'email,public_profile',
        },
      });
      if (error) throw error;
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = mode === "signup" ? form : { email: form.email, password: form.password };
    const parsed = authSchema.safeParse(payload);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !captchaToken) {
      toast.error("Vui lòng xác thực Captcha trước khi tiếp tục");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            emailRedirectTo: `https://zendakavn.dpdns.org`,
            data: { display_name: form.displayName },
            ...(captchaToken ? { captchaToken } : {}),
          },
        });
        if (error) throw error;
        toast.success("Đăng ký thành công! Đang chuyển hướng...");
        navigate("/");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error) throw error;
        toast.success("Đăng nhập thành công!");
        navigate("/");
      }
    } catch (err) {
      const message = errorMessage(err);
      toast.error(message.includes("Invalid") ? "Email hoặc mật khẩu không đúng" : message);
      setCaptchaToken("");
      setCaptchaResetKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  const illustration = useMemo(() => (
    <img src="/logo-80.webp" alt="Logo" width={48} height={48} decoding="async" className="w-full h-full object-cover" />
  ), []);

  const formContent = (
    <>
      <Link to="/" className={vip ? "vip-auth-logo" : "flex items-center justify-center gap-2 mb-8"}>
        {vip ? (
          <>
            <span className="vip-auth-logo-mark">{illustration}</span>
            <span className="vip-auth-logo-text">ZendakaVN</span>
          </>
        ) : (
          <>
            <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-glow border-2 border-white/10 bg-secondary">
              {illustration}
            </div>
            <span className="text-2xl font-display font-bold gradient-text">ZendakaVN</span>
          </>
        )}
      </Link>

      {vip && (
        <div className="flex justify-center mb-4">
          <VipBadge label={mode === "signin" ? "Chào mừng trở lại" : "Tạo tài khoản VIP"} size="sm" />
        </div>
      )}

      <h1 className="text-2xl font-display font-bold text-center mb-2">
        {mode === "signin" ? "Chào mừng trở lại" : "Tạo tài khoản"}
      </h1>
      <p className="text-center text-muted-foreground mb-6 text-sm">
        {mode === "signin" ? "Đăng nhập để nạp thẻ & mua Robux" : "Đăng ký miễn phí trong 30 giây"}
      </p>

      <form onSubmit={submit} className="space-y-4">
        {mode === "signup" && (
          <div className="space-y-2">
            <Label htmlFor="dn">Tên hiển thị</Label>
            <Input
              id="dn"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              placeholder="Player123"
              maxLength={40}
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="em">Email</Label>
          <Input
            id="em"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="you@example.com"
            maxLength={255}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw">Mật khẩu</Label>
          <Input
            id="pw"
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="••••••"
            minLength={6}
            maxLength={72}
            required
          />
        </div>
        {mode === "signin" && (
          <button
            type="button"
            onClick={() => navigate("/reset-password")}
            className="w-full text-right text-xs text-muted-foreground hover:text-primary transition-smooth -mt-2"
          >
            Quên mật khẩu?
          </button>
        )}
        <div className="pt-1">
          <TurnstileWidget
            resetKey={captchaResetKey}
            onVerify={(token) => setCaptchaToken(token)}
            onExpire={() => setCaptchaToken("")}
          />
        </div>
        <Button
          type="submit"
          disabled={loading}
          className={`w-full transition-smooth text-base h-11 font-bold ${vip ? "vip-btn vip-btn-gold" : "bg-gradient-primary hover:opacity-90 shadow-glow font-semibold"}`}
        >
          {loading ? "Đang xử lý..." : mode === "signin" ? "Đăng nhập" : "Đăng ký"}
        </Button>
      </form>

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">Hoặc tiếp tục với</span>
        </div>
      </div>

      <Button
        variant="outline"
        type="button"
        className="w-full transition-smooth"
        onClick={signInWithGoogle}
      >
        <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
          <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Google
      </Button>

      <Button
        variant="outline"
        type="button"
        className="w-full mt-3 transition-smooth"
        onClick={signInWithFacebook}
      >
        <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="#1877F2">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
        Facebook
      </Button>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="w-full mt-4 text-sm text-muted-foreground hover:text-primary transition-smooth"
      >
        {mode === "signin" ? "Chưa có tài khoản? Đăng ký ngay" : "Đã có tài khoản? Đăng nhập"}
      </button>
    </>
  );

  if (vip) {
    return (
      <AppShell hideNav>
        <div className="vip-auth-shell">
          <aside className="vip-auth-showcase" aria-label="Giới thiệu ZendakaVN VIP">
            <div>
              <span className="vip-eyebrow">
                <Sparkles aria-hidden="true" /> ZendakaVN Premium
              </span>
              <h2 className="vip-auth-title">
                Một tài khoản,
                <br />
                <span className="vip-text-gold">trọn trải nghiệm VIP</span>.
              </h2>
              <p className="vip-auth-desc">
                Đăng nhập để nạp thẻ, mua Robux, đặt đơn cày và kiếm Z-Point trong giao diện VIP riêng. Thành viên VIP
                mở khóa toàn bộ không gian cao cấp của ZendakaVN.
              </p>
            </div>

            <ul className="vip-auth-perks">
              <li className="vip-auth-perk">
                <span><Wallet aria-hidden="true" /></span>
                Nạp thẻ 6 nhà mạng, duyệt tự động
              </li>
              <li className="vip-auth-perk">
                <span><Sparkles aria-hidden="true" /></span>
                Z-Point, điểm danh và mini game mỗi ngày
              </li>
              <li className="vip-auth-perk">
                <span><ShieldCheck aria-hidden="true" /></span>
                Thanh toán bảo mật qua Supabase Auth
              </li>
              <li className="vip-auth-perk">
                <span><Zap aria-hidden="true" /></span>
                Giao diện VIP toàn site cho thành viên
              </li>
            </ul>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">Thành viên VIP hiện hoạt động</span>
              <span className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-warning" aria-hidden="true" />
                <VipBadge label="Premium Experience" size="xs" />
              </span>
            </div>
          </aside>

          <div className="vip-auth-panel">{formContent}</div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell hideNav>
      <div className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md glass-card p-8 shadow-elevated animate-float-up">
        {formContent}
      </div>
      </div>
    </AppShell>
  );
}
