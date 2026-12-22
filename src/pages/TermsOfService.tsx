import { AppShell } from "./AppShell";
import { FileText } from "lucide-react";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipPageHeader } from "@/components/vip/ui";
import { VipLegalToc } from "@/components/vip/VipLegalToc";

export default function TermsOfService() {
  const { active: vip } = useVipTheme();
  return (
    <AppShell>
      <div className={vip ? "vip-page vip-page-narrow" : "container mx-auto px-4 py-10 max-w-3xl"}>
        {vip && (
          <VipPageHeader
            icon={FileText}
            eyebrow="Trung tâm pháp lý"
            title={<>Điều khoản dịch vụ</>}
            description="Thông tin pháp lý minh bạch dành cho mọi thành viên ZendakaVN."
          />
        )}
        <div className={vip ? "vip-legal-grid" : ""}>
        {vip && <VipLegalToc />}
        <div className={vip ? "vip-panel vip-legal-card space-y-6" : "glass-card p-6 sm:p-8 space-y-6"}>
          <div className="flex items-center gap-3 border-b border-border/40 pb-4">
            <FileText className="w-7 h-7 text-primary shrink-0" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-display font-bold">Điều khoản dịch vụ</h1>
              <p className="text-xs text-muted-foreground mt-1">Cập nhật lần cuối: {new Date().getFullYear()} — Shop ZendakaVN</p>
            </div>
          </div>

          <div className={vip ? "vip-legal-body" : "space-y-5 text-sm sm:text-base text-muted-foreground leading-relaxed"}>
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">1. Tài khoản</h2>
              <p>Bạn dùng dịch vụ của shop tức là bạn đồng ý với các quy định này. Bạn tự giữ kín thông tin đăng nhập của mình. Không gian lận hay lợi dụng lỗi hệ thống.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">2. Đăng nhập bằng Google</h2>
              <p>Bạn có thể đăng nhập bằng tài khoản Google. Shop nhận email, tên và ảnh đại diện (nếu có) để tạo tài khoản. Shop không lưu mật khẩu Google của bạn. Bạn tự bảo mật tài khoản Google của mình.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">3. Đăng nhập bằng Facebook</h2>
              <p>Bạn có thể đăng nhập bằng tài khoản Facebook. Shop nhận email, tên và ảnh đại diện (nếu Facebook cung cấp) để tạo tài khoản. Shop không lưu mật khẩu Facebook của bạn. Bạn tự bảo mật tài khoản Facebook của mình.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">4. Nạp thẻ</h2>
              <p>Bạn nhập đúng nhà mạng, mệnh giá, seri và mã thẻ. Nhập sai mệnh giá có thể bị trừ phí theo cổng thanh toán.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">5. Z-Point và điểm danh</h2>
              <p>Z-Point ký hiệu là “Ƶ”. Đây là điểm thưởng, không phải tiền. Mỗi ngày bạn nhận tối đa 1 lần: 1 Ƶ từ thứ Hai đến thứ Bảy, 2 Ƶ vào Chủ Nhật.</p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">6. Gói auto điểm danh — 10.000₫/năm</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Gói trừ 10.000₫ từ số dư ví. Hệ thống tự điểm danh mỗi ngày: 1 Ƶ từ thứ Hai đến thứ Bảy, 2 Ƶ Chủ Nhật.</li>
                <li>Khi gói năm đầu còn hiệu lực, nút mua bị khóa. Bạn không mua thêm năm được.</li>
                <li>Bạn bật “tự động gia hạn” ở trang Z-Point thì khi hết hạn, hệ thống trừ 10.000₫ và cộng thêm 1 năm. Không đủ tiền thì tự tắt gia hạn.</li>
                <li>Bạn tắt tự động gia hạn thì hết hạn sẽ không trừ tiền. Bạn vẫn tự điểm danh bằng tay được.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">7. Hoàn tiền và hủy gói</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Hoàn 100% nếu trừ tiền mà gói không kích hoạt do lỗi shop, trừ tiền trùng, hoặc bạn hủy trước lượt auto đầu tiên.</li>
                <li>Gói đã kích hoạt và đã cộng điểm thì không hoàn tiền. Hủy giữa hạn cũng không hoàn phần còn lại.</li>
                <li>Muốn hủy, bạn liên hệ hỗ trợ của shop kèm email tài khoản. Tiền hoàn (nếu có) về số dư ví trong 3–7 ngày làm việc.</li>
                <li>Lỗi hệ thống làm thiếu điểm: shop sẽ cộng bù điểm hoặc gia hạn gói tương ứng.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">8. Thay đổi điều khoản</h2>
              <p>Shop có quyền sửa điều khoản khi cần. Điều khoản mới áp dụng từ lúc được đăng tại trang này.</p>
            </section>
          </div>
        </div>
        </div>
      </div>
    </AppShell>
  );
}
