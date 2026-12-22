import { useVipTheme } from "@/context/VipThemeContext";
import { VipMembershipCard } from "@/components/vip/VipMembershipCard";

// Mục "Mua gói VIP" trong trang Cài đặt: dùng thẻ VIP khi giao diện VIP đang bật,
// còn lại dùng thẻ thường để vẫn hiển thị đúng khi CSS VIP chưa được tải.
// Quyền VIP và trạng thái thật vẫn do server quyết định (RPC buy_vip_checkin / set_vip_renew).
export function VipPurchaseCard() {
  const { active } = useVipTheme();
  return <VipMembershipCard id="vip-purchase" plain={!active} />;
}
