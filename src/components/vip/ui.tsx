import { type ReactNode } from "react";
import { Crown, Inbox, Loader2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

// ============================================================================
// ZendakaVN — bộ thành phần giao diện VIP dùng chung.
// Chỉ hiển thị khi giao diện VIP đang bật (server đã xác nhận VIP).
// ============================================================================

/** Huy hiệu VIP có ánh kim chạy qua. */
export function VipBadge({
  label = "VIP",
  size = "sm",
  className,
}: {
  label?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  return (
    <span className={cn("vip-badge", `vip-badge-${size}`, className)}>
      <Crown className="vip-badge-icon" aria-hidden="true" />
      <span className="vip-badge-label">{label}</span>
      <span className="vip-badge-shine" aria-hidden="true" />
    </span>
  );
}

/** Khối nội dung trang VIP. Không dùng scroll-reveal để tránh vẽ lại khối lớn khi cuộn. */
export function VipReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={cn("vip-reveal is-visible", className)}>{children}</div>;
}

/** Tiêu đề trang kiểu VIP: huy hiệu nhỏ, tiêu đề lớn, mô tả và hành động. */
export function VipPageHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
}: {
  icon?: typeof Crown;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="vip-page-header">
      <div className="vip-page-header-main">
        {Icon && (
          <span className="vip-page-header-icon" aria-hidden="true">
            <Icon />
          </span>
        )}
        <div className="vip-page-header-copy">
          {eyebrow && (
            <span className="vip-eyebrow">
              <Sparkles aria-hidden="true" />
              {eyebrow}
            </span>
          )}
          <h1 className="vip-page-title">{title}</h1>
          {description && <p className="vip-page-desc">{description}</p>}
        </div>
      </div>
      {actions && <div className="vip-page-header-actions">{actions}</div>}
    </header>
  );
}

/** Tiêu đề khu vực nội dung (dùng cho các section trên trang chủ, trang danh sách). */
export function VipSectionTitle({
  icon: Icon,
  eyebrow,
  title,
  accent,
  description,
  action,
  align = "left",
}: {
  icon?: typeof Crown;
  eyebrow?: string;
  title: ReactNode;
  accent?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  align?: "left" | "center";
}) {
  return (
    <div className={cn("vip-section-title", align === "center" && "is-center")}>
      <div className="vip-section-title-copy">
        {eyebrow && (
          <span className="vip-eyebrow">
            {Icon ? <Icon aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            {eyebrow}
          </span>
        )}
        <h2 className="vip-section-h2">
          {title}
          {accent && <span className="vip-text-gold">{accent}</span>}
        </h2>
        {description && <p className="vip-section-desc">{description}</p>}
      </div>
      {action && <div className="vip-section-title-action">{action}</div>}
    </div>
  );
}

/** Khung nội dung VIP có viền vàng mảnh, chiều sâu và tiêu đề rõ ràng. */
export function VipPanel({
  id,
  icon: Icon,
  title,
  subtitle,
  action,
  children,
  className,
  tone = "default",
}: {
  id?: string;
  icon?: typeof Crown;
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "default" | "gold" | "danger" | "violet";
}) {
  return (
    <section
      id={id}
      className={cn(
        "vip-panel",
        tone === "gold" && "vip-panel-gold",
        tone === "violet" && "vip-panel-violet",
        tone === "danger" && "vip-panel-danger",
        className,
      )}
    >
      {(title || action) && (
        <header className="vip-panel-head">
          <div className="vip-panel-title-wrap">
            {Icon && (
              <span className="vip-panel-icon" aria-hidden="true">
                <Icon />
              </span>
            )}
            <div className="vip-panel-title-copy">
              <h2 className="vip-panel-title">{title}</h2>
              {subtitle && <p className="vip-panel-sub">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="vip-panel-action">{action}</div>}
        </header>
      )}
      <div className="vip-panel-body">{children}</div>
    </section>
  );
}

/** Thẻ chỉ số nhanh. */
export function VipStat({
  icon: Icon,
  label,
  value,
  hint,
  tone = "gold",
  className,
}: {
  icon?: typeof Crown;
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "gold" | "violet" | "emerald" | "rose";
  className?: string;
}) {
  return (
    <div className={cn("vip-stat", `vip-stat-${tone}`, className)}>
      {Icon && (
        <span className="vip-stat-icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <div className="vip-stat-copy">
        <span className="vip-stat-label">{label}</span>
        <span className="vip-stat-value">{value}</span>
        {hint && <span className="vip-stat-hint">{hint}</span>}
      </div>
    </div>
  );
}

/** Trạng thái trống có thiết kế riêng cho VIP. */
export function VipEmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: typeof Crown;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="vip-empty">
      <span className="vip-empty-icon" aria-hidden="true">
        <Icon />
      </span>
      <h3 className="vip-empty-title">{title}</h3>
      {description && <p className="vip-empty-desc">{description}</p>}
      {action && <div className="vip-empty-action">{action}</div>}
    </div>
  );
}

/** Trạng thái đang tải với các thanh sáng chạy. */
export function VipLoading({
  label = "Đang tải dữ liệu...",
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="vip-loading" role="status" aria-live="polite">
      <div className="vip-loading-head">
        <Loader2 className="vip-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="vip-loading-rows" aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
          <span key={i} className="vip-skeleton" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </div>
    </div>
  );
}

/** Nhãn trạng thái nhỏ (thành công, chờ, lỗi...). */
export function VipStatusPill({
  tone = "muted",
  children,
}: {
  tone?: "success" | "warning" | "danger" | "muted" | "gold";
  children: ReactNode;
}) {
  return <span className={cn("vip-status-pill", `is-${tone}`)}>{children}</span>;
}
