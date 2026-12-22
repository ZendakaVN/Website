import { AppShell } from "./AppShell";
import { ShieldCheck } from "lucide-react";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipPageHeader } from "@/components/vip/ui";
import { VipLegalToc } from "@/components/vip/VipLegalToc";

export default function PrivacyPolicy() {
  const { active: vip } = useVipTheme();
  return (
    <AppShell>
      <div className={vip ? "vip-page vip-page-narrow" : "container mx-auto px-4 py-10 max-w-3xl"}>
        {vip && (
          <VipPageHeader
            icon={ShieldCheck}
            eyebrow="Trung tâm pháp lý"
            title={<>Chính sách bảo mật</>}
            description="Thông tin pháp lý minh bạch dành cho mọi thành viên ZendakaVN."
          />
        )}
        <div className={vip ? "vip-legal-grid" : ""}>
        {vip && <VipLegalToc />}
        <div className={vip ? "vip-panel vip-legal-card space-y-6" : "glass-card p-6 sm:p-8 space-y-6"}>
          <div className="flex items-center gap-3 border-b border-border/40 pb-4">
            <ShieldCheck className="w-7 h-7 text-primary shrink-0" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold">Chính sách bảo mật (Privacy Policy)</h1>
              <p className="text-xs text-muted-foreground mt-1">Cập nhật lần cuối: {new Date().getFullYear()} — Shop ZendakaVN</p>
            </div>
          </div>

          <div className={vip ? "vip-legal-body" : "space-y-4 text-sm sm:text-base text-muted-foreground leading-relaxed"}>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">1. Thông tin chúng tôi thu thập</h2>
              <p>
                Khi bạn đăng ký hoặc đăng nhập vào Shop ZendakaVN (bao gồm qua Email hoặc Google), chúng tôi chỉ thu thập các thông tin cơ bản cần thiết như địa chỉ email, tên hiển thị và lịch sử giao dịch trên hệ thống.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">2. Mục đích sử dụng thông tin</h2>
              <p>
                Thông tin của bạn được sử dụng để xác thực tài khoản, xử lý đơn nạp thẻ, đơn mua Robux, cày game và hỗ trợ khách hàng khi có sự cố phát sinh.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">3. Bảo mật dữ liệu</h2>
              <p>
                Chúng tôi cam kết không bán, trao đổi hoặc chia sẻ thông tin cá nhân của bạn cho bên thứ ba, ngoại trừ các đối tác thanh toán/xác thực cần thiết để hoàn tất giao dịch của bạn.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">4. Liên hệ</h2>
              <p>
                Nếu có thắc mắc về chính sách bảo mật hoặc yêu cầu xóa dữ liệu tài khoản, vui lòng liên hệ quản trị viên qua các kênh hỗ trợ chính thức trên website.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-foreground">5. Hướng dẫn xóa dữ liệu người dùng</h2>
              <p>
                Bạn có thể yêu cầu xóa toàn bộ dữ liệu tài khoản và thông tin liên kết với Facebook khỏi hệ thống của chúng tôi bất kỳ lúc nào bằng một trong hai cách sau:
              </p>
              <div className="space-y-2">
                <p className="font-semibold text-foreground">Xóa trực tiếp trên website</p>
                <p>
                  Đăng nhập vào tài khoản của bạn, vào phần <span className="font-medium text-foreground">Cài đặt tài khoản</span> và chọn <span className="font-medium text-foreground">Xóa tài khoản</span>. Toàn bộ dữ liệu liên quan trong cơ sở dữ liệu sẽ bị xóa vĩnh viễn.
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-foreground">Gỡ quyền truy cập từ Facebook</p>
                <ol className="list-decimal pl-5 space-y-1">
                  <li>Truy cập <span className="font-medium text-foreground">Cài đặt &amp; quyền riêng tư &gt; Cài đặt</span> trên tài khoản Facebook của bạn.</li>
                  <li>Vào mục <span className="font-medium text-foreground">Ứng dụng và trang web</span>.</li>
                  <li>Tìm ứng dụng của chúng tôi và nhấn <span className="font-medium text-foreground">Xóa</span>.</li>
                </ol>
              </div>
              <p>
                Nếu gặp sự cố khi xóa dữ liệu, vui lòng liên hệ qua email:{" "}
                <a href="mailto:jendakavn@gmail.com" className="text-primary font-medium hover:underline">jendakavn@gmail.com</a>.
              </p>
            </section>
          </div>
        </div>
        </div>
      </div>
    </AppShell>
  );
}
