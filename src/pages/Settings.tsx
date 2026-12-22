import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { createClient } from "@supabase/supabase-js";
import { db } from "@/lib/db";
import { errorMessage } from "@/lib/error";
import { AppShell } from "./AppShell";
import { VipThemeToggle } from "@/components/vip/VipThemeToggle";
import { VipPurchaseCard } from "@/components/vip/VipPurchaseCard";
import { ThemePreferenceCard } from "@/components/ThemePreferenceCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Settings as SettingsIcon, Save, Lock, LogOut, Wallet, Trash2, AlertTriangle, Image as ImageIcon, Upload, Loader2, Mail, FolderOpen, Monitor, Smartphone, RefreshCw, ShieldCheck, Crown, Sparkles, UserRound, Palette } from "lucide-react";
import { formatVND } from "@/data/discount";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipBadge, VipPageHeader, VipStat } from "@/components/vip/ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { isVideoBackgroundUrl, isAllowedBackgroundUrl } from "@/lib/backgroundUrl";
import { useQueryClient } from "@tanstack/react-query";

type DeviceRow = {
  id: string;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  updated_at: string;
};

// Đọc các phương thức đăng nhập của user. Tài khoản chỉ đăng nhập bằng
// Google/Facebook (không có danh tính email) thì không có mật khẩu.
type IdentityRow = { provider?: string };
function hasEmailIdentity(user: { identities?: IdentityRow[] | null }): boolean {
  return (user.identities ?? []).some((identity) => identity.provider === "email");
}

// Đọc session_id từ access token (JWT) để biết thiết bị đang dùng
function getSessionIdFromToken(token?: string | null): string | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.session_id === "string" ? payload.session_id : null;
  } catch {
    return null;
  }
}

function describeDevice(ua?: string | null): string {
  if (!ua) return "Thiết bị không rõ";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Chrome\/|CriOS/.test(ua)
        ? "Chrome"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Trình duyệt";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} trên ${os}` : browser;
}

function formatDateTime(value?: string | null): string {
  if (!value) return "Không rõ";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Không rõ";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SettingsPage() {
  const { active: vip } = useVipTheme();
  const { user, profile, session, refreshProfile, signOut, loading } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [bgUrl, setBgUrl] = useState(profile?.background_url ?? "");
  const [pwd, setPwd] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [savingBg, setSavingBg] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadsRef = useRef<string[]>([]);
  const [uploadedDrafts, setUploadedDrafts] = useState<Array<{ name: string; url: string }>>([]);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [captchaDialogOpen, setCaptchaDialogOpen] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSentOnce, setOtpSentOnce] = useState(false);
  const isInitialized = useRef(false);
  const queryClient = useQueryClient();
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);
  const [deviceToRevoke, setDeviceToRevoke] = useState<DeviceRow | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteOtp, setDeleteOtp] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteHasEmailIdentity, setDeleteHasEmailIdentity] = useState<boolean | null>(null);
  const [deleteOtpError, setDeleteOtpError] = useState<string | null>(null);
  const [deleteOtpVerified, setDeleteOtpVerified] = useState(false);
  const [sendingDeleteOtp, setSendingDeleteOtp] = useState(false);
  const [verifyingDeleteOtp, setVerifyingDeleteOtp] = useState(false);
  const [deleteOtpCooldown, setDeleteOtpCooldown] = useState(0);
  const [deleteCaptchaToken, setDeleteCaptchaToken] = useState<string | null>(null);
  const [deleteCaptchaResetKey, setDeleteCaptchaResetKey] = useState(0);
  const hasDeleteCaptcha = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);
  const [logoutAllDialogOpen, setLogoutAllDialogOpen] = useState(false);
  const [logoutAllOtp, setLogoutAllOtp] = useState("");
  const [logoutAllError, setLogoutAllError] = useState<string | null>(null);
  const [logoutAllSending, setLogoutAllSending] = useState(false);
  const [logoutAllCooldown, setLogoutAllCooldown] = useState(0);
  const [logoutAllCaptchaToken, setLogoutAllCaptchaToken] = useState<string | null>(null);
  const [logoutAllCaptchaResetKey, setLogoutAllCaptchaResetKey] = useState(0);
  const [logoutAllBusy, setLogoutAllBusy] = useState(false);
  const currentSessionId = getSessionIdFromToken(session?.access_token);

  const loadDevices = async () => {
    if (!user) return;
    setLoadingDevices(true);
    const { data, error } = await db.rpc("list_my_sessions");
    if (error) {
      setDevicesError(error.message);
      setDevices([]);
    } else {
      setDevicesError(null);
      setDevices((data ?? []) as DeviceRow[]);
    }
    setLoadingDevices(false);
  };

  useEffect(() => {
    if (user) loadDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Khởi tạo giá trị từ profile. Dùng isInitialized để tránh việc 
  // dữ liệu từ DB tự động ghi đè lên những gì người dùng đang nhập vào ô link.
  useEffect(() => {
    if (profile && !isInitialized.current) {
      const dbName = profile.display_name || "";
      const dbBg = profile.background_url || "";
      setName(dbName);
      setBgUrl(dbBg);
      isInitialized.current = true;
    }
  }, [profile]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (deleteOtpCooldown <= 0) return;
    const timer = setInterval(() => {
      setDeleteOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [deleteOtpCooldown]);

  useEffect(() => {
    if (logoutAllCooldown <= 0) return;
    const timer = setInterval(() => {
      setLogoutAllCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [logoutAllCooldown]);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  // Tự động dọn các ảnh đã upload nháp nếu user thoát trang hoặc đóng tab mà chưa bấm Lưu
  useEffect(() => {
    const cleanupPending = () => {
      for (const url of pendingUploadsRef.current) {
        const blob = new Blob([JSON.stringify({ oldUrl: url, userId: user?.id })], { type: "application/json" });
        navigator.sendBeacon("/api/delete-background", blob);
      }
      pendingUploadsRef.current = [];
    setUploadedDrafts([]);
    };
    window.addEventListener("beforeunload", cleanupPending);
    return () => {
      window.removeEventListener("beforeunload", cleanupPending);
      cleanupPending();
    };
  }, [user?.id]);

  if (loading || !user) return null;

  const saveName = async () => {
    const clean = name.trim();
    if (!clean) return toast.error("Tên không được rỗng");
    if (clean.length > 32) return toast.error("Tên tối đa 32 ký tự");
    if (clean === (profile?.display_name ?? "")) return toast.info("Tên chưa thay đổi");
    setSavingName(true);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .update({ display_name: clean })
        .eq("id", user.id)
        .select("display_name")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Supabase không lưu tên. Cần cấp quyền UPDATE cho bảng profiles (RLS).");
      setName(data.display_name ?? clean);
      // Lưu thêm vào metadata để tên không mất khi đổi thiết bị
      try {
        await supabase.auth.updateUser({ data: { display_name: clean } });
      } catch {
        // Không bắt buộc: chỉ là bản sao trong metadata
      }
      toast.success("Đã cập nhật tên hiển thị");
      await refreshProfile();
      queryClient.invalidateQueries();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingName(false);
    }
  };

  const saveBg = async () => {
    const newUrl = bgUrl?.trim() || "";
    
    // Chỉ lưu khi link đúng đuôi file ảnh/video cho phép (.exe, .html, .php... bị từ chối)
    if (newUrl && !isAllowedBackgroundUrl(newUrl)) {
      return toast.error("Chỉ nhận link ảnh (.jpg, .png, .webp, .gif, .bmp, .avif) hoặc video (.mp4, .webm, .mov, .m4v). Link sai đuôi file sẽ bị từ chối.");
    }

    setSavingBg(true);
    const oldUrl = profile?.background_url;

    // Cập nhật URL mới (có thể là link ngoài hoặc link vừa upload) vào Database
    const { error } = await supabase.from("profiles").update({ background_url: newUrl }).eq("id", user.id);
    setSavingBg(false);

    if (error) return toast.error(error.message);

    // Xóa hình nền cũ và các ảnh upload nháp khác (không phải ảnh vừa chọn lưu)
    const urlsToDelete = new Set<string>();
    if (oldUrl && oldUrl !== newUrl && oldUrl.startsWith("/backgrounds/")) {
      urlsToDelete.add(oldUrl);
    }
    for (const pendingUrl of pendingUploadsRef.current) {
      if (pendingUrl !== newUrl && pendingUrl.startsWith("/backgrounds/")) {
        urlsToDelete.add(pendingUrl);
      }
    }
    pendingUploadsRef.current = [];
    setUploadedDrafts([]);

    for (const urlToDelete of urlsToDelete) {
      fetch("/api/delete-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldUrl: urlToDelete, userId: user.id }),
      }).catch(() => {});
    }

    toast.success("Đã cập nhật hình nền");
    await refreshProfile();
    queryClient.invalidateQueries(); // Refresh lại giao diện
  };

  // Chuyển ảnh tĩnh (jpg, png, webp, bmp, avif) sang WebP ở chất lượng 1.0, giữ nguyên kích thước gốc.
  // GIF giữ nguyên vì chuyển đổi ở trình duyệt sẽ mất chuyển động.
  const convertToWebP = (file: File): Promise<File> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;

          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("Không thể tạo context canvas"));
          ctx.drawImage(img, 0, 0);
          canvas.toBlob(
            (blob) => {
              if (!blob) return reject(new Error("Chuyển đổi WebP thất bại"));
              const webpFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
                type: "image/webp",
              });
              resolve(webpFile);
            },
            "image/webp",
            1.0 // Chất lượng cao nhất, không giảm chất lượng
          );
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const uploadFileToServer = async (file: File, captchaToken?: string) => {
    if (!user) return;
    setUploading(true);
    try {
      let fileToUpload: File = file;

      // File WebP sẵn và video thì giữ nguyên. Ảnh khác: chuyển sang WebP chất lượng 1.0,
      // chỉ dùng bản WebP khi nhẹ hơn file gốc. Nặng hơn hoặc chuyển lỗi thì dùng file gốc của user.
      const isVideoUpload = file.type.startsWith("video/");
      if (!isVideoUpload && file.type !== "image/webp" && file.type !== "image/gif") {
        try {
          const webpFile = await convertToWebP(file);
          if (webpFile.size < file.size) {
            if (webpFile.size > 5 * 1024 * 1024) {
              throw new Error("Ảnh sau khi xử lý vẫn vượt quá 5MB");
            }
            fileToUpload = webpFile;
          }
        } catch (err) {
          // Đã có file gốc không vượt 5MB thì giữ nguyên file gốc, trừ lỗi vượt 5MB ở trên
          if (err instanceof Error && err.message.includes("vượt quá 5MB")) throw err;
          fileToUpload = file;
        }
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Không đọc được file tải lên"));
        reader.readAsDataURL(fileToUpload);
      });

      const response = await fetch("/api/upload-background", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, userId: user.id, captchaToken }),
      });

      const result = await response.json();
      if (!response.ok || !result?.url) {
        throw new Error(result?.error || "Tải file lên máy chủ thất bại");
      }

      pendingUploadsRef.current.push(result.url);
      setUploadedDrafts((prev) => [...prev, { name: file.name, url: result.url }]);
      setBgUrl(result.url);
      toast.success("Tải file lên máy chủ thành công, nhấn Lưu để áp dụng");
    } catch (err) {
      toast.error("Lỗi: " + errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;

    if (uploadedDrafts.length >= 10) {
      return toast.error("Chỉ được tải lên tối đa 10 file trong một lần");
    }

    const allowedTypes = [
      "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif",
      "video/mp4", "video/webm", "video/quicktime", "video/x-m4v",
    ];
    if (!allowedTypes.includes(file.type)) {
      return toast.error("Chỉ hỗ trợ ảnh (.jpg, .png, .webp, .gif, .bmp, .avif) hoặc video (.mp4, .webm, .mov, .m4v) tối đa 5MB");
    }

    if (file.size > 5 * 1024 * 1024) {
      return toast.error("File quá lớn (tối đa 5MB)");
    }

    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && !captchaVerified) {
      setPendingUploadFile(file);
      setCaptchaDialogOpen(true);
      return;
    }

    await uploadFileToServer(file);
  };

  const savePwd = async () => {
    if (pwd.length < 6) return toast.error("Mật khẩu tối thiểu 6 ký tự");
    setSavingPwd(true);
    const { error } = await supabase.auth.updateUser({ password: pwd });
    setSavingPwd(false);
    if (error) return toast.error(error.message);
    toast.success("Đổi mật khẩu thành công");
    setPwd("");
  };

  const resetDeleteDialog = () => {
    setDeleteDialogOpen(false);
    setDeleteOtp("");
    setDeletePassword("");
    setDeleteHasEmailIdentity(null);
    setDeleteOtpError(null);
    setDeleteOtpVerified(false);
    setDeleteCaptchaToken(null);
    setDeleteCaptchaResetKey((k) => k + 1);
    setCountdown(0);
  };

  // Xóa tài khoản dùng mẫu Reauthentication: gửi mã bằng reauthenticate().
  // Supabase chỉ kiểm tra mã này khi đổi mật khẩu kèm nonce, không có đường kiểm mã riêng.
  // Nên verifyDeleteOtp kiểm tra mật khẩu trước bằng một client riêng, rồi mới gọi đổi mật khẩu.
  const sendDeleteOtp = async () => {
    if (!user?.email) {
      toast.error("Tài khoản không có email để nhận mã");
      return;
    }
    if (hasDeleteCaptcha && !deleteCaptchaToken) {
      toast.error("Vui lòng hoàn thành xác thực bảo mật bên dưới trước");
      return;
    }
    setSendingDeleteOtp(true);
    try {
      const { error } = await supabase.auth.reauthenticate();
      if (error) throw error;
      setDeleteOtpCooldown(60);
      toast.success(`Đã gửi mã OTP tới ${user.email}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      // Captcha là bước chặn ở trang web. Token dùng một lần rồi đặt lại.
      setDeleteCaptchaToken(null);
      setDeleteCaptchaResetKey((k) => k + 1);
      setSendingDeleteOtp(false);
    }
  };

  // Chỉ kiểm tra mật khẩu khi tài khoản có danh tính email. Tài khoản đăng nhập
  // bằng Google/Facebook không có mật khẩu, nên không gửi mật khẩu lên máy chủ.
  const verifyDeleteOtp = async (code: string) => {
    setVerifyingDeleteOtp(true);
    setDeleteOtpError(null);
    try {
      let currentUser = user;
      const { data: userData } = await supabase.auth.getUser();
      if (userData.user) currentUser = userData.user;
      const isEmailAccount = hasEmailIdentity(currentUser);
      setDeleteHasEmailIdentity(isEmailAccount);
      if (isEmailAccount && !deletePassword) {
        setDeleteOtpError("Hãy nhập mật khẩu hiện tại ở ô trên trước rồi nhập lại mã OTP.");
        return;
      }
      // Máy chủ bật captcha thì lần đăng nhập kiểm tra mật khẩu cũng phải gửi
      // mã captcha mới. Thiếu mã này máy chủ trả lỗi, không phải sai mật khẩu.
      if (isEmailAccount && hasDeleteCaptcha && !deleteCaptchaToken) {
        setDeleteOtpError("Hãy hoàn thành xác thực bảo mật bên dưới trước rồi thử lại. Mã OTP vẫn giữ nguyên.");
        return;
      }
      if (isEmailAccount) {
        // Bước 1: kiểm tra mật khẩu vừa nhập có đúng là mật khẩu hiện tại không,
        // bằng client riêng (không lưu phiên, không đụng phiên đăng nhập chính).
        // Sai mật khẩu thì dừng ngay tại đây, tuyệt đối không gọi đổi mật khẩu.
        const checkClient = createClient(
        import.meta.env.VITE_SUPABASE_URL,
        import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false, storageKey: "delete-check-client" } }
      );
        const { error: signInError } = await checkClient.auth.signInWithPassword({
          email: currentUser.email ?? "",
          password: deletePassword,
          options: deleteCaptchaToken ? { captchaToken: deleteCaptchaToken } : undefined,
        });
        await checkClient.auth.signOut().catch(() => {});
        // Mã captcha dùng một lần. Đặt lại để lần thử sau phải làm lại.
        setDeleteCaptchaToken(null);
        setDeleteCaptchaResetKey((k) => k + 1);
        if (signInError) {
          // Chỉ khi máy chủ xác nhận sai mật khẩu mới báo sai. Các lỗi khác
          // (mạng, captcha, giới hạn) phải hiện đúng lỗi, không được báo sai.
          const isInvalidCredentials =
            signInError.code === "invalid_credentials" ||
            /invalid login credentials/i.test(signInError.message ?? "");
          if (isInvalidCredentials) {
            setDeleteOtpError("Mật khẩu hiện tại không đúng. Hãy nhập lại mật khẩu.");
          } else {
            setDeleteOtpError(`Chưa kiểm tra được mật khẩu. Lỗi máy chủ: ${signInError.message}`);
          }
          setDeleteOtp("");
          return;
        }
      }

      // Bước 2 (chỉ tài khoản email): mật khẩu đã đúng. Gọi đổi mật khẩu kèm mã OTP.
      // Supabase kiểm tra mã trước, rồi mới báo mật khẩu mới trùng mật khẩu cũ.
      // - Mã sai (khi máy chủ ép kiểm tra): báo lỗi mã, mật khẩu không đổi.
      // - Mã đúng: báo "trùng mật khẩu cũ". Đây chính là dấu hiệu đã xác thực xong,
      //   và mật khẩu vẫn giữ nguyên vì máy chủ dừng trước khi ghi mật khẩu mới.
      // Tài khoản Google/Facebook: không có mật khẩu để đổi, nên chỉ gọi
      // reauthenticate() lại để máy chủ kiểm tra mã. Mã sai sẽ báo lỗi ở đây.
      if (isEmailAccount) {
        const { error } = await supabase.auth.updateUser({ password: deletePassword, nonce: code });
        const isSamePasswordError =
          error?.code === "same_password" || /different from the old password/i.test(error?.message ?? "");
        if (error && !isSamePasswordError) {
          setDeleteOtpError(`Chưa xác thực được. Kiểm tra lại mã OTP. Lỗi máy chủ: ${error.message}`);
          setDeleteOtp("");
          return;
        }
      } else {
        // Tài khoản Google/Facebook không có mật khẩu. Mã Reauthentication chỉ
        // kiểm được qua đổi mật khẩu kèm nonce, nên gửi một mật khẩu tạm ngẫu
        // nhiên mà người dùng không biết. Mã đúng thì máy chủ nhận và đặt mật
        // khẩu tạm này; tài khoản sắp bị xóa nên không còn dùng mật khẩu nữa.
        // Mã sai (khi máy chủ ép kiểm tra) sẽ báo lỗi ở đây.
        const probePassword = `Del${crypto.randomUUID().replace(/-/g, "")}9x`;
        const { error } = await supabase.auth.updateUser({ password: probePassword, nonce: code });
        if (error) {
          setDeleteOtpError(`Mã OTP không đúng hoặc đã hết hạn. Lỗi máy chủ: ${error.message}`);
          setDeleteOtp("");
          return;
        }
      }
    } finally {
      setVerifyingDeleteOtp(false);
    }
    setDeleteOtpVerified(true);
    setCountdown(10);
    toast.success("Xác thực OTP thành công");
  };

  const resetLogoutAllDialog = () => {
    setLogoutAllDialogOpen(false);
    setLogoutAllOtp("");
    setLogoutAllError(null);
    setLogoutAllCaptchaToken(null);
    setLogoutAllCaptchaResetKey((k) => k + 1);
  };

  // Đăng xuất tất cả thiết bị dùng mẫu Magic Link or OTP và captcha ở máy chủ.
  const sendLogoutAllOtp = async () => {
    if (!user?.email) {
      toast.error("Tài khoản không có email để nhận mã");
      return;
    }
    if (hasDeleteCaptcha && !logoutAllCaptchaToken) {
      toast.error("Vui lòng hoàn thành xác thực bảo mật bên dưới trước");
      return;
    }
    setLogoutAllSending(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: user.email,
        options: {
          shouldCreateUser: false,
          ...(logoutAllCaptchaToken ? { captchaToken: logoutAllCaptchaToken } : {}),
        },
      });
      if (error) throw error;
      setLogoutAllCooldown(60);
      toast.success(`Đã gửi mã OTP tới ${user.email}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLogoutAllCaptchaToken(null);
      setLogoutAllCaptchaResetKey((k) => k + 1);
      setLogoutAllSending(false);
    }
  };

  const verifyLogoutAllOtp = async (code: string) => {
    if (!user?.email) return;
    setLogoutAllBusy(true);
    setLogoutAllError(null);
    const { error } = await supabase.auth.verifyOtp({
      email: user.email,
      token: code,
      type: "email",
    });
    if (error) {
      setLogoutAllBusy(false);
      setLogoutAllError("Mã OTP không đúng hoặc đã hết hạn. Nhập lại hoặc gửi mã mới.");
      setLogoutAllOtp("");
      return;
    }
    try {
      const { error: rpcError } = await db.rpc("revoke_other_sessions");
      if (rpcError) throw rpcError;
      resetLogoutAllDialog();
      toast.success("Đã đăng xuất tất cả thiết bị khác");
      await loadDevices();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLogoutAllBusy(false);
    }
  };

  const handleRevokeDevice = async (device: DeviceRow) => {
    setRevokingDeviceId(device.id);
    try {
      const { data, error } = await db.rpc("revoke_my_session", { p_session_id: device.id });
      if (error) throw error;
      setDeviceToRevoke(null);
      if (!data) {
        toast.info("Phiên đăng nhập này đã hết.");
        await loadDevices();
        return;
      }
      toast.success("Đã đăng xuất thiết bị khỏi tài khoản");
      if (device.id === currentSessionId) {
        await signOut();
        navigate("/auth");
        return;
      }
      await loadDevices();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRevokingDeviceId(null);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const { error } = await db.rpc("delete_own_account", {});
      if (error) throw error;
      
      resetDeleteDialog();
      toast.success("Tài khoản đã được xóa vĩnh viễn.");
      // Xóa cache để bảng xếp hạng cập nhật ngay lập tức
      queryClient.invalidateQueries({ queryKey: ['leaderboard-alltime'] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard-monthly'] });
      await signOut();
      navigate("/");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const vipScrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const profileInitial = (profile?.display_name || user.email || "U").charAt(0).toUpperCase();

  return (
    <AppShell>
      <div className={vip ? "vip-page vip-page-wide" : "container mx-auto px-4 py-8 max-w-2xl"}>
        {vip && (
          <>
            <VipPageHeader
              icon={SettingsIcon}
              eyebrow="Trung tâm tài khoản"
              title={<>Cài đặt <span className="vip-text-gold">& VIP</span></>}
              description="Quản lý thông tin cá nhân, gói thành viên, giao diện VIP, hình nền và bảo mật tài khoản."
              actions={<VipBadge label="Thành viên VIP" size="sm" />}
            />

            <section className="vip-profile-hero mb-4" aria-label="Tổng quan tài khoản">
              <div className="vip-profile-row">
                <span className="vip-profile-avatar" aria-hidden="true">{profileInitial}</span>
                <div className="vip-profile-info">
                  <div className="vip-profile-name">
                    {profile?.display_name || "Thành viên ZendakaVN"}
                    <VipBadge label="VIP" size="xs" />
                  </div>
                  <div className="vip-profile-email">{user.email}</div>
                </div>
              </div>
              <div className="vip-profile-stats">
                <VipStat icon={Wallet} tone="gold" label="Số dư ví" value={formatVND(profile?.balance ?? 0)} />
                <VipStat icon={Sparkles} tone="violet" label="Tổng đã nạp" value={formatVND(profile?.total_deposited ?? 0)} />
              </div>
            </section>
          </>
        )}

        {!vip && (
          <>
            <div className="flex items-center gap-2 mb-6">
              <SettingsIcon className="w-6 h-6 text-primary" />
              <h1 className="text-2xl font-display font-bold">Cài đặt tài khoản</h1>
            </div>

            <div className="glass-card p-5 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Wallet className="w-5 h-5 text-primary" />
                <div>
                  <div className="text-xs text-muted-foreground">Số dư hiện tại</div>
                  <div className="font-bold text-lg">{formatVND(profile?.balance ?? 0)}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Tổng đã nạp</div>
                <div className="font-semibold">{formatVND(profile?.total_deposited ?? 0)}</div>
              </div>
            </div>
          </>
        )}

        <div className={vip ? "vip-settings-grid" : ""}>
          {vip && (
            <nav className="vip-settings-nav" aria-label="Mục cài đặt">
              <span className="vip-settings-nav-label">Điều hướng</span>
              <button type="button" onClick={() => vipScrollTo("settings-profile")}>
                <UserRound aria-hidden="true" /> Thông tin cá nhân
              </button>
              <button type="button" onClick={() => vipScrollTo("settings-theme")}>
                <Palette aria-hidden="true" /> Giao diện
              </button>
              <button type="button" onClick={() => vipScrollTo("settings-background")}>
                <ImageIcon aria-hidden="true" /> Hình nền
              </button>
              <button type="button" onClick={() => vipScrollTo("settings-membership")}>
                <Crown aria-hidden="true" /> Gói VIP & giao diện
              </button>
              <button type="button" onClick={() => vipScrollTo("settings-security")}>
                <ShieldCheck aria-hidden="true" /> Thiết bị & bảo mật
              </button>
              <button type="button" className="is-danger" onClick={() => vipScrollTo("settings-danger")}>
                <AlertTriangle aria-hidden="true" /> Khu vực nguy hiểm
              </button>
            </nav>
          )}

          <div className={vip ? "vip-settings-main" : ""}>
        <div id="settings-profile" className={vip ? "vip-panel" : "glass-card p-5 mb-4"}>
          <h2 className={vip ? "vip-panel-title mb-3 flex items-center gap-2" : "font-display font-bold mb-3"}>
            {vip && <span className="vip-panel-icon"><UserRound aria-hidden="true" /></span>}
            Thông tin cá nhân
          </h2>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Email</Label>
              <div className="flex gap-2 items-center">
                <Input value={user.email ?? ""} disabled className="flex-1" />
                <Dialog
                  open={emailDialogOpen}
                  onOpenChange={(open) => {
                    setEmailDialogOpen(open);
                    if (!open) {
                      setOtpCode("");
                    }
                  }}
                >
                  <DialogTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="shrink-0 h-10 px-3 text-xs font-semibold">
                      <Mail className="w-3.5 h-3.5 mr-1.5" /> Đổi email
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Đổi địa chỉ email</DialogTitle>
                      <DialogDescription>
                        Nhập email mới, bấm gửi mã OTP và nhập mã xác nhận được gửi tới Email mới.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="new-email" className="text-xs">Email mới</Label>
                        <Input
                          id="new-email"
                          type="email"
                          placeholder="nhapemailmoi@example.com"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="email-otp" className="text-xs">Mã OTP</Label>
                        <div className="flex gap-2">
                          <Input
                            id="email-otp"
                            placeholder="Nhập mã OTP"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            className="flex-1"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            disabled={sendingOtp || otpCooldown > 0}
                            onClick={async () => {
                              const trimmed = newEmail.trim();
                              if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                                return toast.error("Vui lòng nhập email mới hợp lệ");
                              }
                              if (trimmed.toLowerCase() === (user.email ?? "").toLowerCase()) {
                                return toast.error("Email mới phải khác email hiện tại");
                              }
                              setSendingOtp(true);
                              try {
                                const { error } = await supabase.auth.updateUser({ email: trimmed });
                                if (error) throw error;
                                setOtpSentOnce(true);
                                setOtpCooldown(20);
                                toast.success("Đã gửi mã OTP tới email mới!");
                              } catch (err) {
                                toast.error(errorMessage(err));
                              } finally {
                                setSendingOtp(false);
                              }
                            }}
                            className="shrink-0 min-w-[110px]"
                          >
                            {sendingOtp ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : otpCooldown > 0 ? (
                              `${otpCooldown}s`
                            ) : otpSentOnce ? (
                              "Gửi lại"
                            ) : (
                              "Gửi mã OTP"
                            )}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">Mã OTP được gửi qua Email mới</p>
                      </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                      <Button type="button" variant="ghost" onClick={() => setEmailDialogOpen(false)}>
                        Hủy
                      </Button>
                      <Button
                        type="button"
                        className="bg-gradient-primary"
                        disabled={verifyingEmailOtp || !newEmail.trim() || !otpCode.trim()}
                        onClick={async () => {
                          const trimmedEmail = newEmail.trim();
                          const trimmedOtp = otpCode.trim();
                          if (!trimmedEmail || !trimmedOtp) {
                            return toast.error("Vui lòng nhập đầy đủ email mới và mã OTP");
                          }
                          setVerifyingEmailOtp(true);
                          try {
                            const { error } = await supabase.auth.verifyOtp({
                              email: trimmedEmail,
                              token: trimmedOtp,
                              type: "email_change",
                            });
                            if (error) throw error;
                            await supabase.auth.refreshSession();
                            toast.success("Đổi email thành công!");
                            setEmailDialogOpen(false);
                            setNewEmail("");
                            setOtpCode("");
                            setOtpCooldown(0);
                            setOtpSentOnce(false);
                          } catch (err) {
                            toast.error(errorMessage(err));
                          } finally {
                            setVerifyingEmailOtp(false);
                          }
                        }}
                      >
                        {verifyingEmailOtp ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                        Xác nhận đổi email
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
            <div>
              <Label className="text-xs" htmlFor="display-name">Tên hiển thị</Label>
              <Input
                id="display-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveName();
                  }
                }}
                placeholder="Nhập tên hiển thị"
                maxLength={32}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button onClick={saveName} disabled={savingName} className="bg-gradient-primary h-8 px-2.5 text-sm sm:h-10 sm:px-4 sm:py-2">
                {savingName ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin sm:w-4 sm:h-4 sm:mr-2" /> : <Save className="w-3.5 h-3.5 mr-1.5 sm:w-4 sm:h-4 sm:mr-2" />} Lưu thay đổi
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/reset-password")}
                className="h-8 px-2.5 text-sm sm:h-10 sm:px-4 sm:py-2 border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 hover:text-amber-700 dark:hover:text-amber-300 font-semibold"
              >
                <Lock className="w-3.5 h-3.5 mr-1.5 sm:w-4 sm:h-4 sm:mr-2" /> Đổi mật khẩu
              </Button>
            </div>
          </div>
        </div>

        <ThemePreferenceCard vip={vip} />

        <div id="settings-background" className={vip ? "vip-panel" : "glass-card p-5 mb-4"}>
          <h2 className={vip ? "vip-panel-title mb-3 flex items-center gap-2" : "font-display font-bold mb-3 flex items-center gap-2"}>
            <ImageIcon className={vip ? "w-5 h-5 text-warning" : "w-4 h-4 text-primary"} /> Hình nền website
          </h2>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Link ảnh (.jpg, .png, .webp, .gif, .bmp, .avif) hoặc video (.mp4, .webm, .mov, .m4v). Tải lên tối đa 5MB.</Label>
              <div className="flex gap-2">
                <Input value={bgUrl} onChange={(e) => setBgUrl(e.target.value)} placeholder="https://example.com/video.mp4" />
                <input type="file" ref={fileInputRef} onChange={handleUpload} accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v" className="hidden" />
                <Button 
                  type="button" 
                  variant="secondary" 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                </Button>
                {uploadedDrafts.length >= 2 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" size="icon" title="Chọn file đã tải lên">
                        <FolderOpen className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-w-[260px]">
                      {uploadedDrafts.map((item) => (
                        <DropdownMenuItem
                          key={item.url}
                          onClick={() => setBgUrl(item.url)}
                          className={`cursor-pointer truncate ${bgUrl === item.url ? "font-semibold text-primary" : ""}`}
                        >
                          <span className="truncate">{item.name}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </div>

            {/* Xem trước hình nền để biết link có hoạt động hay không */}
            {bgUrl && (
              <div className="mt-2 rounded-lg border border-border/50 overflow-hidden bg-secondary/20 aspect-video relative group">
                {isVideoBackgroundUrl(bgUrl) ? (
                  <video src={bgUrl} autoPlay muted loop playsInline className="w-full h-full object-cover" />
                ) : (
                  <img src={bgUrl} alt="Preview" className="w-full h-full object-cover" />
                )}
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs font-semibold">Xem trước hiển thị</div>
              </div>
            )}

            <Button onClick={saveBg} disabled={savingBg} variant="outline" className="w-full sm:w-auto">
              <Save className="w-4 h-4 mr-2" /> Lưu hình nền
            </Button>
          </div>
        </div>

        <div id="settings-membership" className={vip ? "vip-settings-section" : "flex flex-col gap-4"}>
          {/* Mục mua gói VIP trong Cài đặt. */}
          <VipPurchaseCard />

          {/* Mục Giao diện VIP: component tự ẩn nếu server không xác nhận VIP còn hạn. */}
          <VipThemeToggle />
        </div>

        <Dialog
          open={captchaDialogOpen}
          onOpenChange={(open) => {
            setCaptchaDialogOpen(open);
            if (!open) setPendingUploadFile(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Xác thực bảo mật</DialogTitle>
              <DialogDescription>
                Vui lòng hoàn thành xác thực Captcha cho lần tải ảnh lên đầu tiên.
              </DialogDescription>
            </DialogHeader>
            <div className="py-2">
              <TurnstileWidget
                onVerify={async (token) => {
                  const fileToRun = pendingUploadFile;
                  setCaptchaVerified(true);
                  setCaptchaDialogOpen(false);
                  setPendingUploadFile(null);
                  if (fileToRun) {
                    await uploadFileToServer(fileToRun, token);
                  }
                }}
              />
            </div>
          </DialogContent>
        </Dialog>

        <div id="settings-security" className={vip ? "vip-panel" : "glass-card p-5 mb-4"}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h2 className={vip ? "vip-panel-title flex items-center gap-2" : "font-display font-bold flex items-center gap-2"}>
              <ShieldCheck className={vip ? "w-5 h-5 text-warning" : "w-4 h-4 text-primary"} /> Thiết bị đăng nhập
            </h2>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setLogoutAllDialogOpen(true)}
            >
              <LogOut className="w-4 h-4 mr-2" /> Đăng xuất tất cả thiết bị
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="Tải lại danh sách thiết bị"
              onClick={loadDevices}
              disabled={loadingDevices}
            >
              <RefreshCw className={`w-4 h-4 ${loadingDevices ? "animate-spin" : ""}`} />
            </Button>
          </div>
          </div>
          <p className="text-xs text-muted-foreground mb-2">
            Các thiết bị đang đăng nhập vào tài khoản. Nhấn thùng rác để đăng xuất thiết bị đó.
          </p>
          {loadingDevices ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Đang tải danh sách thiết bị...
            </div>
          ) : devicesError ? (
            <p className="text-sm text-destructive break-words">
              Không tải được danh sách thiết bị: {devicesError}
            </p>
          ) : devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có thiết bị nào.</p>
          ) : (
            <ul className="divide-y divide-border">
              {devices.map((device) => {
                const isCurrent = device.id === currentSessionId;
                const isMobile = /Mobile|Android|iPhone|iPad|iPod/.test(device.user_agent ?? "");
                return (
                  <li key={device.id} className="flex items-center gap-3 py-3">
                    {isMobile ? (
                      <Smartphone className="w-5 h-5 text-primary shrink-0" />
                    ) : (
                      <Monitor className="w-5 h-5 text-primary shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold truncate">{describeDevice(device.user_agent)}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                            Thiết bị này
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {device.ip ? `IP: ${device.ip} • ` : ""}Đăng nhập: {formatDateTime(device.created_at)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Hoạt động cuối: {formatDateTime(device.updated_at)}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      title="Đăng xuất thiết bị này"
                      onClick={() => setDeviceToRevoke(device)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <Dialog open={logoutAllDialogOpen} onOpenChange={(open) => (open ? setLogoutAllDialogOpen(true) : resetLogoutAllDialog())}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Đăng xuất tất cả thiết bị khác?</DialogTitle>
              <DialogDescription>
                Mã OTP sẽ gửi tới email {user.email ?? ""}. Nhập đủ số, hệ thống tự đăng xuất các thiết bị khác và giữ thiết bị này.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Label className="text-xs" htmlFor="logout-all-otp">Nhập mã OTP</Label>
              <div className="flex gap-2">
                <Input
                  id="logout-all-otp"
                  value={logoutAllOtp}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 8);
                    setLogoutAllOtp(value);
                    setLogoutAllError(null);
                    if (value.length === 8) verifyLogoutAllOtp(value);
                  }}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="Nhập 8 số"
                  maxLength={8}
                  disabled={logoutAllBusy}
                  aria-invalid={!!logoutAllError}
                  className={logoutAllError ? "border-destructive text-destructive focus-visible:ring-destructive text-center tracking-widest" : "text-center tracking-widest"}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={sendLogoutAllOtp}
                  disabled={logoutAllSending || logoutAllCooldown > 0 || (hasDeleteCaptcha && !logoutAllCaptchaToken)}
                  className="shrink-0 min-w-[112px]"
                >
                  {logoutAllSending ? <Loader2 className="w-4 h-4 animate-spin" /> : logoutAllCooldown > 0 ? `${logoutAllCooldown}s` : "Gửi mã OTP"}
                </Button>
              </div>
              <TurnstileWidget
                resetKey={logoutAllCaptchaResetKey}
                onVerify={(token) => setLogoutAllCaptchaToken(token)}
                onExpire={() => setLogoutAllCaptchaToken(null)}
              />
              {logoutAllError && <p className="text-xs text-destructive">{logoutAllError}</p>}
              {logoutAllBusy && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" /> Đang kiểm tra mã...
                </p>
              )}
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={resetLogoutAllDialog} disabled={logoutAllBusy}>Hủy</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!deviceToRevoke} onOpenChange={(open) => { if (!open) setDeviceToRevoke(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Đăng xuất thiết bị này?</DialogTitle>
              <DialogDescription>
                {deviceToRevoke
                  ? `${describeDevice(deviceToRevoke.user_agent)}${deviceToRevoke.ip ? ` (IP: ${deviceToRevoke.ip})` : ""} sẽ bị đăng xuất khỏi tài khoản.`
                  : ""}
                {deviceToRevoke && deviceToRevoke.id === currentSessionId
                  ? " Đây là thiết bị bạn đang dùng, bạn sẽ bị đăng xuất ngay."
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={() => setDeviceToRevoke(null)} disabled={!!revokingDeviceId}>
                Hủy
              </Button>
              <Button
                variant="destructive"
                onClick={() => deviceToRevoke && handleRevokeDevice(deviceToRevoke)}
                disabled={!!revokingDeviceId}
              >
                {revokingDeviceId ? "Đang xử lý..." : "Đăng xuất thiết bị"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <div className={vip ? "vip-settings-section" : "flex flex-col gap-3"}>
          <Button variant="outline" className="w-full justify-start" onClick={async () => { await signOut(); navigate("/auth"); }}>
            <LogOut className="w-4 h-4 mr-2" /> Đăng xuất
          </Button>

          <div id="settings-danger" className={vip ? "vip-panel vip-panel-danger" : "mt-8 pt-6 border-t border-destructive/20"}>
            <h2 className={vip ? "text-destructive font-display font-bold mb-3 flex items-center gap-2 text-base" : "text-destructive font-display font-bold mb-3 flex items-center gap-2"}>
              <AlertTriangle className="w-4 h-4" /> Khu vực nguy hiểm
            </h2>
            <Dialog
              open={deleteDialogOpen}
              onOpenChange={(open) => (open ? setDeleteDialogOpen(true) : resetDeleteDialog())}
            >
              <DialogTrigger asChild>
                <Button variant="destructive" className="w-full justify-start bg-destructive/10 text-destructive hover:bg-destructive hover:text-white transition-all">
                  <Trash2 className="w-4 h-4 mr-2" /> Xóa tài khoản vĩnh viễn
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Bạn có chắc chắn muốn xóa tài khoản?</DialogTitle>
                  <DialogDescription>
                    Hành động này không thể hoàn tác. Toàn bộ số dư ({formatVND(profile?.balance ?? 0)}) và dữ liệu của bạn trên Supabase sẽ bị xóa vĩnh viễn.
                  </DialogDescription>
                </DialogHeader>

                {deleteOtpVerified && countdown > 0 && (
                  <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-4 text-center">
                    <div className="text-sm font-semibold text-destructive">Đã xác thực email thành công</div>
                    <div className="text-3xl font-bold text-destructive font-display my-1">{countdown}s</div>
                    <div className="text-xs text-destructive/80">Vui lòng đợi đếm ngược về 0 rồi chọn xóa.</div>
                  </div>
                )}

                {!(deleteOtpVerified && countdown > 0) && (
                <div className="space-y-3">
                    {deleteHasEmailIdentity !== false && (
                    <div className="space-y-1.5">
                      <Label className="text-xs" htmlFor="delete-password">
                        Mật khẩu hiện tại của tài khoản này
                      </Label>
                      <Input
                        id="delete-password"
                        type="password"
                        value={deletePassword}
                        onChange={(e) => {
                          setDeletePassword(e.target.value);
                          setDeleteOtpError(null);
                        }}
                        placeholder="Nhập mật khẩu hiện tại"
                        autoComplete="current-password"
                        disabled={verifyingDeleteOtp || deleteOtpVerified}
                      />
                    </div>
                    )}
                    {deleteHasEmailIdentity === false && (
                      <p className="text-xs text-muted-foreground">
                        Tài khoản này đăng nhập bằng Google/Facebook và không có mật khẩu. Chỉ cần nhập mã OTP.
                      </p>
                    )}
                    <Label className="text-xs" htmlFor="delete-otp">
                      Nhập mã OTP gửi tới email {user.email ?? ""}
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="delete-otp"
                        value={deleteOtp}
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, "").slice(0, 8);
                          setDeleteOtp(value);
                          setDeleteOtpError(null);
                          if (value.length === 8) verifyDeleteOtp(value);
                        }}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="Nhập 8 số"
                        maxLength={8}
                        disabled={verifyingDeleteOtp || deleteOtpVerified}
                        aria-invalid={!!deleteOtpError}
                        className={
                          deleteOtpError
                            ? "border-destructive text-destructive focus-visible:ring-destructive text-center tracking-widest"
                            : "text-center tracking-widest"
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={sendDeleteOtp}
                        disabled={sendingDeleteOtp || deleteOtpCooldown > 0 || (hasDeleteCaptcha && !deleteCaptchaToken)}
                        className="shrink-0 min-w-[112px]"
                      >
                        {sendingDeleteOtp ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : deleteOtpCooldown > 0 ? (
                          `${deleteOtpCooldown}s`
                        ) : (
                          "Gửi mã OTP"
                        )}
                      </Button>
                    </div>
                    {deleteOtp.length === 8 && !deleteOtpVerified && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        disabled={verifyingDeleteOtp}
                        onClick={() => verifyDeleteOtp(deleteOtp)}
                      >
                        {verifyingDeleteOtp ? "Đang kiểm tra..." : "Xác thực mã OTP"}
                      </Button>
                    )}
                    <div className="space-y-1.5">
                      <TurnstileWidget
                        resetKey={deleteCaptchaResetKey}
                        onVerify={(token) => setDeleteCaptchaToken(token)}
                        onExpire={() => setDeleteCaptchaToken(null)}
                      />
                    </div>
                    {deleteOtpError && <p className="text-xs text-destructive">{deleteOtpError}</p>}
                    {verifyingDeleteOtp && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" /> Đang kiểm tra mã...
                      </p>
                    )}
                    {deleteOtpVerified ? (
                      countdown === 0 ? (
                        <p className="text-xs font-semibold text-green-600 dark:text-green-400">
                          Đã xác thực email thành công.
                        </p>
                      ) : null
                    ) : null}
                  </div>
                )}

                <DialogFooter className="gap-2 sm:gap-0">
                  <Button variant="outline" onClick={resetDeleteDialog} disabled={deleting}>Hủy</Button>
                  <Button
                    variant="destructive"
                    onClick={handleDeleteAccount}
                    disabled={deleting || !deleteOtpVerified || countdown > 0}
                  >
                    {deleting
                      ? "Đang xóa..."
                      : !deleteOtpVerified
                        ? "Chưa xác thực"
                        : "Xác nhận xóa"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
