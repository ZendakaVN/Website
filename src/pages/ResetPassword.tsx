import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { errorMessage } from "@/lib/error";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppShell } from "./AppShell";
import { toast } from "sonner";
import { KeyRound, ShieldCheck, Loader2, ArrowLeft, Crown, Sparkles, Zap } from "lucide-react";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipBadge } from "@/components/vip/ui";

export default function ResetPassword() {
  const { active: vip } = useVipTheme();
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [linkError, setLinkError] = useState("");
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendCaptchaToken, setResendCaptchaToken] = useState("");
  const [resendCaptchaKey, setResendCaptchaKey] = useState(0);
  // Mật khẩu cũ + popup quên mật khẩu (dành cho user đang đăng nhập)
  const [oldPassword, setOldPassword] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotVerifying, setForgotVerifying] = useState(false);
  const [forgotCaptchaToken, setForgotCaptchaToken] = useState("");
  const [forgotCaptchaKey, setForgotCaptchaKey] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    const clearUrl = () => {
      window.history.replaceState({}, "", "/reset-password");
    };

    const markReady = (emailFromSession?: string | null) => {
      if (cancelled) return;
      setReady(true);
      if (emailFromSession) setEmail(emailFromSession);
      setVerifying(false);
    };

    // Supabase phát sự kiện PASSWORD_RECOVERY khi tự xử lý token trong URL hash
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) {
        markReady(session.user?.email);
      }
    });

    const init = async () => {
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
      const query = url.searchParams;

      // 1. Supabase trả lỗi trên URL (link hết hạn hoặc đã dùng)
      const errorCode = hash.get("error_code") || query.get("error_code");
      const errorDescription = hash.get("error_description") || query.get("error_description");
      if (errorCode) {
        if (!cancelled) {
          setLinkError(
            errorCode === "otp_expired"
              ? "Liên kết đã hết hạn hoặc đã được dùng rồi. Vui lòng yêu cầu gửi lại email mới."
              : errorDescription || "Liên kết không hợp lệ."
          );
          setVerifying(false);
        }
        clearUrl();
        return;
      }

      // 2. Link dạng token_hash (mẫu email tuỳ chỉnh)
      const tokenHash = query.get("token_hash");
      if (tokenHash) {
        const type = query.get("type") || "recovery";
        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as "recovery",
        });
        if (error) {
          if (!cancelled) {
            setLinkError("Liên kết đã hết hạn hoặc đã được dùng rồi. Vui lòng yêu cầu gửi lại email mới.");
            setVerifying(false);
          }
        } else {
          markReady(data.user?.email);
        }
        clearUrl();
        return;
      }

      // 3. Link dạng PKCE (?code=...)
      const code = query.get("code");
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error && data.session) {
          markReady(data.session.user?.email);
          clearUrl();
          return;
        }
        // Không đổi được mã (mở ở trình duyệt khác): vẫn thử session sẵn có bên dưới
        clearUrl();
      }

      // 4. Link dạng implicit (#access_token=...): supabase-js tự xử lý khi khởi tạo
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        markReady(data.session.user?.email ?? "");
      } else if (!cancelled) {
        setVerifying(false);
      }
    };

    init();

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Gửi lại email đặt lại mật khẩu khi user chưa đăng nhập (link hết hạn)
  const sendRecovery = async () => {
    const parsed = z.string().trim().email("Email không hợp lệ").safeParse(email);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !resendCaptchaToken) {
      toast.error("Vui lòng xác thực Captcha trước khi gửi email");
      return;
    }
    setResendLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
        ...(resendCaptchaToken ? { captchaToken: resendCaptchaToken } : {}),
      });
      if (error) throw error;
      toast.success("Đã gửi email. Kiểm tra hộp thư để lấy mã OTP!");
      setResendSent(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setResendLoading(false);
      setResendCaptchaToken("");
      setResendCaptchaKey((k) => k + 1);
    }
  };

  // Xác thực mã OTP rồi đặt mật khẩu mới cho user chưa đăng nhập
  const submitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const parsed = z.string().trim().email("Email không hợp lệ").safeParse(cleanEmail);
    if (!parsed.success) return toast.error(parsed.error.issues[0].message);
    if (!/^\d{8}$/.test(otp.trim())) return toast.error("Mã OTP gồm 8 chữ số");
    if (password.length < 6) return toast.error("Mật khẩu tối thiểu 6 ký tự");
    if (password !== confirm) return toast.error("Mật khẩu nhập lại không khớp");
    setOtpLoading(true);
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: otp.trim(),
        type: "recovery",
      });
      if (verifyError) throw verifyError;
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Đổi mật khẩu thành công!");
      setTimeout(() => navigate("/"), 1500);
    } catch (err) {
      const msg = errorMessage(err);
      toast.error(
        /invalid|expired|token/i.test(msg) ? "Mã OTP không đúng hoặc đã hết hạn" : msg
      );
    } finally {
      setOtpLoading(false);
    }
  };

  // Gửi mã OTP từ popup Quên mật khẩu
  const sendForgotOtp = async () => {
    const target = (user?.email || email).trim();
    if (!target) return toast.error("Không tìm thấy email tài khoản");
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !forgotCaptchaToken) {
      return toast.error("Vui lòng xác thực Captcha trước khi gửi email");
    }
    setForgotSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(target, {
        redirectTo: `${window.location.origin}/reset-password`,
        ...(forgotCaptchaToken ? { captchaToken: forgotCaptchaToken } : {}),
      });
      if (error) throw error;
      toast.success("Đã gửi mã OTP. Kiểm tra hộp thư để lấy mã!");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setForgotSending(false);
      setForgotCaptchaToken("");
      setForgotCaptchaKey((k) => k + 1);
    }
  };

  // Nhập đúng mã OTP thì bỏ ô mật khẩu cũ
  const confirmForgotOtp = async () => {
    const target = (user?.email || email).trim();
    if (!target) return toast.error("Không tìm thấy email tài khoản");
    if (!/^\d{8}$/.test(forgotOtp.trim())) return toast.error("Mã OTP gồm 8 chữ số");
    setForgotVerifying(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: target,
        token: forgotOtp.trim(),
        type: "recovery",
      });
      if (error) throw error;
      setOtpVerified(true);
      setOldPassword("");
      setForgotOtp("");
      setForgotOpen(false);
      toast.success("Xác thực OTP thành công. Nhập mật khẩu mới bên dưới.");
    } catch (err) {
      const msg = errorMessage(err);
      toast.error(/invalid|expired|token/i.test(msg) ? "Mã OTP không đúng hoặc đã hết hạn" : msg);
    } finally {
      setForgotVerifying(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpVerified && !oldPassword) return toast.error("Vui lòng nhập mật khẩu cũ");
    if (password.length < 6) return toast.error("Mật khẩu tối thiểu 6 ký tự");
    if (password !== confirm) return toast.error("Mật khẩu nhập lại không khớp");
    setLoading(true);
    try {
      if (!otpVerified) {
        const accountEmail = (user?.email || email).trim();
        if (!accountEmail) throw new Error("Không tìm thấy email tài khoản");
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: accountEmail,
          password: oldPassword,
        });
        if (signInError) {
          if (/captcha/i.test(signInError.message)) {
            throw new Error("Không kiểm tra được mật khẩu cũ. Vui lòng dùng ô Quên mật khẩu (OTP).");
          }
          throw new Error("Mật khẩu cũ không đúng");
        }
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Đổi mật khẩu thành công!");
      // Đợi 1 chút để user kịp đọc toast
      setTimeout(() => navigate("/"), 1500);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell hideNav>
      <div className={vip ? "vip-auth-shell" : "min-h-[85vh] flex items-center justify-center px-4 py-12"}>
      {vip && (
        <aside className="vip-auth-showcase" aria-label="Bảo mật tài khoản VIP">
          <div>
            <span className="vip-eyebrow">
              <Sparkles aria-hidden="true" /> Bảo mật tài khoản
            </span>
            <h2 className="vip-auth-title">
              Khôi phục quyền truy cập
              <br />
              <span className="vip-text-gold">an toàn và nhanh chóng</span>.
            </h2>
            <p className="vip-auth-desc">
              Xác thực bằng mã OTP gửi tới email tài khoản, sau đó đặt mật khẩu mới. Toàn bộ phiên đăng nhập khác vẫn
              được giữ nguyên.
            </p>
          </div>
          <ul className="vip-auth-perks">
            <li className="vip-auth-perk">
              <span><ShieldCheck aria-hidden="true" /></span>
              Mã OTP 8 số gửi qua email tài khoản
            </li>
            <li className="vip-auth-perk">
              <span><KeyRound aria-hidden="true" /></span>
              Đặt mật khẩu mới tối thiểu 6 ký tự
            </li>
            <li className="vip-auth-perk">
              <span><Zap aria-hidden="true" /></span>
              Xác thực Captcha trước khi gửi mã
            </li>
          </ul>
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-warning" aria-hidden="true" />
            <VipBadge label="ZendakaVN Premium" size="xs" />
          </div>
        </aside>
      )}
      <div className={vip ? "vip-auth-panel" : "w-full max-w-md glass-card p-8 shadow-elevated animate-float-up border border-primary/20 relative overflow-hidden"}>
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-3xl" />
        <Link to="/" className="flex items-center justify-center gap-2 mb-8 relative z-10">
          <div className="w-12 h-12 rounded-2xl overflow-hidden shadow-glow border-2 border-white/10 bg-secondary">
            <img src="/logo-80.webp" alt="Logo" width={48} height={48} decoding="async" className="w-full h-full object-cover" />
          </div>
          <span className="text-2xl font-display font-bold gradient-text">ZendakaVN</span>
        </Link>

        {verifying ? (
          <div className="flex flex-col items-center py-12">
            <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
            <p className="text-muted-foreground animate-pulse">Đang xác thực bảo mật...</p>
          </div>
        ) : (
          <>
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-full bg-gradient-primary/10 flex items-center justify-center border border-primary/20">
                <KeyRound className="w-8 h-8 text-primary" />
              </div>
            </div>
            <h1 className="text-2xl font-display font-bold text-center mb-2">Mật khẩu mới</h1>
            <div className="flex flex-col items-center mb-8">
              <p className="text-center text-muted-foreground text-sm max-w-[280px]">
                {ready
                  ? "Vui lòng nhập mật khẩu mới để tiếp tục truy cập vào hệ thống."
                  : linkError || "Liên kết này không còn hiệu lực hoặc đã hết hạn."}
              </p>
            </div>

            {ready ? (
              <form onSubmit={submit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="reset-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email tài khoản</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    value={email || user?.email || ""}
                    disabled
                    readOnly
                    className="h-11 bg-muted/70 text-foreground font-medium border-border cursor-not-allowed disabled:opacity-100"
                  />
                </div>
                {!otpVerified && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="old-pw" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mật khẩu cũ</Label>
                      <button
                        type="button"
                        onClick={() => setForgotOpen(true)}
                        className="text-xs font-semibold text-primary hover:underline transition-smooth"
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                    <Input
                      id="old-pw"
                      type="password"
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder="••••••"
                      className="h-11 bg-secondary/30"
                      maxLength={72}
                      autoComplete="current-password"
                      required
                    />
                  </div>
                )}
                {otpVerified && (
                  <p className="text-xs font-medium text-primary">
                    Đã xác thực OTP. Bạn không cần nhập mật khẩu cũ.
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="np" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mật khẩu mới</Label>
                  <Input
                    id="np"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="h-11 bg-secondary/30"
                    minLength={6}
                    maxLength={72}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cf" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nhập lại mật khẩu</Label>
                  <Input
                    id="cf"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••"
                    className="h-11 bg-secondary/30"
                    minLength={6}
                    maxLength={72}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-primary hover:opacity-90 transition-smooth shadow-glow text-base h-12 font-bold mt-2"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><ShieldCheck className="w-5 h-5 mr-2" /> Đổi mật khẩu ngay</>}
                </Button>
              </form>
            ) : (
              <form onSubmit={submitOtp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reset-email-input" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email tài khoản</Label>
                  <div className="flex gap-2">
                    <Input
                      id="reset-email-input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      maxLength={255}
                      className="h-11 bg-secondary/30 flex-1"
                      required
                    />
                    <Button
                      type="button"
                      onClick={sendRecovery}
                      disabled={resendLoading}
                      className="h-11 px-4 shrink-0 whitespace-nowrap bg-gradient-primary hover:opacity-90 transition-smooth shadow-glow font-bold"
                    >
                      {resendLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Gửi OTP"}
                    </Button>
                  </div>
                </div>
                {resendSent && (
                  <p className="text-xs text-center text-muted-foreground">
                    Đã gửi mã OTP. Kiểm tra hộp thư của bạn.
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="reset-otp" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mã OTP</Label>
                  <Input
                    id="reset-otp"
                    inputMode="numeric"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    placeholder="12345678"
                    maxLength={8}
                    className="h-11 bg-secondary/30 tracking-[0.4em] font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reset-np" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mật khẩu mới</Label>
                  <Input
                    id="reset-np"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="h-11 bg-secondary/30"
                    minLength={6}
                    maxLength={72}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reset-cf" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nhập lại mật khẩu</Label>
                  <Input
                    id="reset-cf"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••"
                    className="h-11 bg-secondary/30"
                    minLength={6}
                    maxLength={72}
                  />
                </div>
                <TurnstileWidget
                  resetKey={resendCaptchaKey}
                  onVerify={(token) => setResendCaptchaToken(token)}
                  onExpire={() => setResendCaptchaToken("")}
                />
                <Button
                  type="submit"
                  disabled={otpLoading}
                  className="w-full bg-gradient-primary hover:opacity-90 transition-smooth shadow-glow text-base h-12 font-bold"
                >
                  {otpLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><ShieldCheck className="w-5 h-5 mr-2" /> Đổi mật khẩu ngay</>}
                </Button>
              </form>
            )}

            <Link to="/auth" className="flex items-center justify-center gap-2 mt-8 text-sm text-muted-foreground hover:text-primary transition-smooth group">
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> 
              Quay lại đăng nhập
            </Link>
          </>
        )}
      </div>
      </div>

      <Dialog
        open={forgotOpen}
        onOpenChange={(open) => {
          setForgotOpen(open);
          if (!open) {
            setForgotOtp("");
            setForgotCaptchaToken("");
            setForgotCaptchaKey((k) => k + 1);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quên mật khẩu?</DialogTitle>
            <DialogDescription>
              Gửi mã OTP tới email {(user?.email || email) || "tài khoản của bạn"}. Nhập đúng mã để đổi mật khẩu
              mà không cần mật khẩu cũ.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Button
              type="button"
              onClick={sendForgotOtp}
              disabled={forgotSending}
              className="w-full h-11 bg-gradient-primary hover:opacity-90 transition-smooth shadow-glow font-bold"
            >
              {forgotSending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Gửi mã OTP"}
            </Button>
            <div className="space-y-2">
              <Label htmlFor="forgot-otp" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Mã OTP
              </Label>
              <Input
                id="forgot-otp"
                inputMode="numeric"
                value={forgotOtp}
                onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="12345678"
                maxLength={8}
                className="h-11 bg-secondary/30 tracking-[0.4em] font-bold"
              />
            </div>
            <TurnstileWidget
              resetKey={forgotCaptchaKey}
              onVerify={(token) => setForgotCaptchaToken(token)}
              onExpire={() => setForgotCaptchaToken("")}
            />
            <Button
              type="button"
              onClick={confirmForgotOtp}
              disabled={forgotVerifying}
              className="w-full h-11 bg-gradient-primary hover:opacity-90 transition-smooth shadow-glow font-bold"
            >
              {forgotVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4 mr-2" /> Xác nhận mã OTP</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
