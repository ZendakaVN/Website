import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarCheck,
  Coins,
  CreditCard,
  Crown,
  Gamepad2,
  Gift,
  History,
  Rocket,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { VipBadge, VipPanel, VipReveal, VipSectionTitle } from "@/components/vip/ui";
import { VipMembershipCard } from "@/components/vip/VipMembershipCard";
import { formatVND } from "@/data/discount";
import { formatZPoint } from "@/lib/zpoint";

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

const QUICK_ACTIONS = [
  {
    id: "card",
    icon: CreditCard,
    title: "Nạp thẻ",
    desc: "6 nhà mạng, duyệt tự động",
    tone: "gold" as const,
  },
  {
    id: "robux",
    icon: Coins,
    title: "Mua Robux",
    desc: "Nhận trong 24 giờ",
    tone: "violet" as const,
  },
  {
    id: "boosting",
    icon: Swords,
    title: "Cày game",
    desc: "Hoàn 100% nếu thất bại",
    tone: "rose" as const,
  },
  {
    id: "games",
    icon: Gamepad2,
    title: "Mini game",
    desc: "Kiếm Z-Point mỗi ngày",
    tone: "emerald" as const,
  },
  {
    to: "/z-point",
    icon: Sparkles,
    title: "Z-Point",
    desc: "Điểm danh & xếp hạng",
    tone: "gold" as const,
  },
  {
    to: "/transactions",
    icon: History,
    title: "Giao dịch",
    desc: "Theo dõi mọi biến động",
    tone: "violet" as const,
  },
];

const OFFERS = [
  {
    tag: "Cày game",
    title: "Hoàn 100% nếu đơn thất bại",
    desc: "Booster pro 24/7, admin duyệt từng đơn. Tiền được hoàn đủ nếu không hoàn thành.",
    cta: "Đặt đơn cày",
    id: "boosting",
    icon: Swords,
    tone: "rose" as const,
  },
  {
    tag: "Nạp thẻ",
    title: "Chiết khấu thẻ đến 21%",
    desc: "Viettel, Vinaphone, Mobifone, Garena, Zing, Vietnamobile — tự động duyệt trong vài giây.",
    cta: "Nạp thẻ ngay",
    id: "card",
    icon: CreditCard,
    tone: "gold" as const,
  },
  {
    tag: "Robux",
    title: "Robux chính hãng, nhận trong 24 giờ",
    desc: "Chọn gói linh hoạt, kiểm tra đúng tài khoản Roblox trước khi xác nhận.",
    cta: "Mua Robux",
    id: "robux",
    icon: Coins,
    tone: "violet" as const,
  },
  {
    tag: "Z-Point",
    title: "Điểm danh & mini game mỗi ngày",
    desc: "Chuỗi điểm danh, 4 mini game và bảng xếp hạng — tối đa 3 lần nhận thưởng mỗi ngày.",
    cta: "Chơi ngay",
    id: "games",
    icon: Sparkles,
    tone: "emerald" as const,
  },
];

const BENEFITS = [
  {
    icon: Crown,
    title: "Giao diện VIP toàn site",
    desc: "Bố cục, điều hướng và thành phần riêng cho thành viên VIP. Bật/tắt bất cứ lúc nào trong Cài đặt.",
  },
  {
    icon: CalendarCheck,
    title: "Auto điểm danh mỗi ngày",
    desc: "Gói VIP bao gồm auto điểm danh: hệ thống tự nhận Z-Point mỗi ngày, kể cả khi bạn không vào web.",
  },
  {
    icon: Zap,
    title: "+0,5 Ƶ mỗi lượt nhận thưởng",
    desc: "Cộng thêm 0,5 Z-Point cho mỗi lần nhận thưởng điểm danh và mini game.",
  },
  {
    icon: BadgeCheck,
    title: "Huy hiệu VIP trên tài khoản",
    desc: "Huy hiệu VIP hiển thị tại thanh điều hướng, bảng xếp hạng và trang tài khoản.",
  },
  {
    icon: Rocket,
    title: "Tự động gia hạn linh hoạt",
    desc: "Bật hoặc tắt gia hạn VIP bất cứ lúc nào. Hết hạn mà không bật thì không trừ tiền.",
  },
  {
    icon: Trophy,
    title: "Bảng xếp hạng & thành tích",
    desc: "Theo dõi chuỗi điểm danh, thứ hạng Z-Point và hành trình thành viên của bạn.",
  },
];

function HeroRings() {
  return (
    <div className="vip-hero-art" aria-hidden="true">
      <span className="vip-hero-ring vip-hero-ring-a" />
      <span className="vip-hero-ring vip-hero-ring-b" />
      <span className="vip-hero-spark vip-hero-spark-a" />
      <span className="vip-hero-spark vip-hero-spark-b" />
      <span className="vip-hero-spark vip-hero-spark-c" />
    </div>
  );
}

// Hero trang chủ dành riêng cho thành viên VIP: lời chào, số dư, quyền lợi
// và thẻ thành viên. Thay thế hoàn toàn Hero thường khi bật giao diện VIP.
export function VipHero() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const displayName = profile?.display_name || user?.email?.split("@")[0] || "Thành viên";
  const firstName = displayName.split(" ")[0];
  const zPoint = profile?.z_point ?? profile?.robux_balance ?? 0;

  return (
    <section className="vip-hero" aria-labelledby="vip-hero-title">
      <HeroRings />
      <div className="vip-hero-inner">
        <div className="vip-hero-copy">
          <span className="vip-eyebrow is-hero">
            <Sparkles aria-hidden="true" /> Không gian thành viên VIP
          </span>
          <h1 id="vip-hero-title" className="vip-hero-title">
            Chào <span className="vip-text-gold">{firstName}</span>,
            <br />
            trải nghiệm ZendakaVN ở <span className="vip-text-shimmer">đẳng cấp cao hơn</span>.
          </h1>
          <p className="vip-hero-desc">
            Một giao diện riêng, điều hướng nhanh và toàn bộ dịch vụ quen thuộc trong một không gian được thiết kế
            dành riêng cho bạn.
          </p>

          <div className="vip-hero-cta">
            <button type="button" className="vip-btn vip-btn-gold" onClick={() => scrollToSection("card")}>
              <Wallet aria-hidden="true" /> Nạp thẻ ngay
            </button>
            <button type="button" className="vip-btn vip-btn-ghost" onClick={() => navigate("/z-point")}>
              <Sparkles aria-hidden="true" /> Khám phá Z-Point <ArrowRight aria-hidden="true" />
            </button>
          </div>

          <div className="vip-hero-stats">
            <div className="vip-hero-stat">
              <span className="vip-hero-stat-label">
                <Wallet aria-hidden="true" /> Số dư ví
              </span>
              <span className="vip-hero-stat-value">{formatVND(profile?.balance ?? 0)}</span>
            </div>
            <div className="vip-hero-stat">
              <span className="vip-hero-stat-label">
                <Sparkles aria-hidden="true" /> Z-Point
              </span>
              <span className="vip-hero-stat-value is-points">{formatZPoint(zPoint)}</span>
            </div>
            <div className="vip-hero-stat">
              <span className="vip-hero-stat-label">
                <ShieldCheck aria-hidden="true" /> Trạng thái
              </span>
              <span className="vip-hero-stat-value">
                <VipBadge label="Đang hoạt động" size="sm" />
              </span>
            </div>
          </div>
        </div>

        <div className="vip-hero-card">
          <VipMembershipCard compact />
        </div>
      </div>
    </section>
  );
}

// Bento thao tác nhanh: đi thẳng tới dịch vụ hoặc trang tài khoản.
export function VipQuickActions() {
  const navigate = useNavigate();

  return (
    <VipReveal className="vip-block">
      <VipSectionTitle
        eyebrow="Truy cập nhanh"
        icon={Rocket}
        title="Bạn muốn làm gì hôm nay?"
        description="Mọi dịch vụ của ZendakaVN, gom trong một bảng thao tác nhanh."
      />
      <div className="vip-quick-grid">
        {QUICK_ACTIONS.map((item, i) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              className={`vip-quick-tile vip-tone-${item.tone}`}
              style={{ animationDelay: `${i * 40}ms` }}
              onClick={() => (item.to ? navigate(item.to) : scrollToSection(item.id!))}
            >
              <span className="vip-quick-icon" aria-hidden="true">
                <Icon />
              </span>
              <span className="vip-quick-copy">
                <span className="vip-quick-title">{item.title}</span>
                <span className="vip-quick-desc">{item.desc}</span>
              </span>
              <ArrowUpRight className="vip-quick-arrow" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </VipReveal>
  );
}

// Bộ sưu tập ưu đãi đang có tại shop, trình bày dành riêng cho thành viên VIP.
export function VipExclusiveOffers() {
  return (
    <VipReveal className="vip-block">
      <VipSectionTitle
        eyebrow="Ưu đãi nổi bật"
        icon={Gift}
        title="Bộ sưu tập dành cho"
        accent=" thành viên VIP"
        description="Các dịch vụ được chọn lọc, mở ngay không cần tìm kiếm."
      />
      <div className="vip-offers-grid">
        {OFFERS.map((offer, i) => {
          const Icon = offer.icon;
          return (
            <article
              key={offer.title}
              className={`vip-offer-card vip-tone-${offer.tone}`}
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="vip-offer-head">
                <span className="vip-offer-icon" aria-hidden="true">
                  <Icon />
                </span>
                <span className="vip-offer-tag">{offer.tag}</span>
              </div>
              <h3 className="vip-offer-title">{offer.title}</h3>
              <p className="vip-offer-desc">{offer.desc}</p>
              <button
                type="button"
                className="vip-offer-cta"
                onClick={() => scrollToSection(offer.id)}
              >
                {offer.cta}
                <ArrowRight aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>
    </VipReveal>
  );
}

// Quyền lợi VIP có thật trên hệ thống, không thêm cam kết ngoài nghiệp vụ hiện có.
export function VipBenefits() {
  return (
    <VipReveal className="vip-block">
      <VipPanel className="vip-benefits-panel" tone="gold">
        <VipSectionTitle
          eyebrow="Đặc quyền thành viên"
          icon={Crown}
          title="Vì sao bạn là"
          accent=" thành viên VIP"
          description="Những quyền lợi đang hoạt động trên tài khoản của bạn."
        />
        <div className="vip-benefits-grid">
          {BENEFITS.map((b, i) => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="vip-benefit" style={{ animationDelay: `${i * 50}ms` }}>
                <span className="vip-benefit-icon" aria-hidden="true">
                  <Icon />
                </span>
                <div>
                  <h3 className="vip-benefit-title">{b.title}</h3>
                  <p className="vip-benefit-desc">{b.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </VipPanel>
    </VipReveal>
  );
}
