import { AppShell } from "./AppShell";
import { ShieldCheck } from "lucide-react";

export default function PrivacyPolicy() {
  return (
    <AppShell>
      <div className="container mx-auto px-4 py-10 max-w-3xl">
        <div className="glass-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 border-b border-border/40 pb-4">
            <ShieldCheck className="w-7 h-7 text-primary shrink-0" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold">Chính sách bảo mật (Privacy Policy)</h1>
              <p className="text-xs text-muted-foreground mt-1">Cập nhật lần cuối: {new Date().getFullYear()} — Shop ZendakaVN</p>
            </div>
          </div>

          <div className="space-y-4 text-sm sm:text-base text-muted-foreground leading-relaxed">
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
          </div>
        </div>
      </div>
    </AppShell>
  );
}
