import { Check, Moon, Palette, Sun } from "lucide-react";
import { useTheme, type Theme } from "@/context/ThemeContext";

const OPTIONS: Array<{
  value: Theme;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: "light",
    label: "Sáng",
    description: "Nền sáng, chữ tối, dịu mắt",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Tối",
    description: "Nền tối, chữ sáng, dễ chịu ban đêm",
    icon: Moon,
  },
];

// Thẻ chọn giao diện Sáng/Tối dùng chung cho trang Cài đặt thường và VIP.
export function ThemePreferenceCard({ vip }: { vip: boolean }) {
  const { theme, setTheme } = useTheme();

  return (
    <section id="settings-theme" className={vip ? "vip-panel" : "glass-card p-5 mb-4"}>
      <h2 className={vip ? "vip-panel-title mb-1 flex items-center gap-2" : "font-display font-bold mb-1 flex items-center gap-2"}>
        {vip ? (
          <span className="vip-panel-icon"><Palette aria-hidden="true" /></span>
        ) : (
          <Palette className="w-4 h-4 text-primary" aria-hidden="true" />
        )}
        Giao diện Sáng / Tối
      </h2>
      <p className={vip ? "vip-panel-sub mb-4" : "text-sm text-muted-foreground mb-4"}>
        Chọn giao diện bạn muốn dùng. Lựa chọn được lưu trên thiết bị này và áp dụng cho cả giao diện thường lẫn VIP.
      </p>

      <div className="theme-choice-grid" role="group" aria-label="Chọn giao diện">
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = theme === option.value;
          return (
            <button
              key={option.value}
              type="button"
              className={`theme-choice${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => setTheme(option.value)}
            >
              <span className={`theme-choice-preview is-${option.value}`} aria-hidden="true">
                <span className="theme-choice-preview-bar" />
                <span className="theme-choice-preview-body">
                  <span />
                  <span />
                  <span />
                </span>
              </span>
              <span className="theme-choice-copy">
                <span className="theme-choice-label">
                  <Icon aria-hidden="true" />
                  {option.label}
                </span>
                <small>{option.description}</small>
              </span>
              <span className="theme-choice-check" aria-hidden="true">
                {active && <Check />}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
