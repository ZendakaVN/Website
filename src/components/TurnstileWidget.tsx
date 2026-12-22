import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: Record<string, unknown>) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  resetKey?: number;
  theme?: "light" | "dark" | "auto";
}

const SCRIPT_ID = "cf-turnstile-script";

export function TurnstileWidget({ onVerify, onExpire, resetKey = 0, theme }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  // Không truyền theme thì lấy theo theme đang áp dụng trên trang (html.dark / html.light),
  // nhờ vậy captcha tự đổi sáng/tối khớp với theme người dùng.
  const [pageTheme, setPageTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light"
  );
  const effectiveTheme = theme ?? pageTheme;

  useEffect(() => {
    if (theme) return;
    const root = document.documentElement;
    const sync = () => setPageTheme(root.classList.contains("dark") ? "dark" : "light");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [theme]);
  // Giữ callback mới nhất mà không cần render lại widget
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

  useEffect(() => {
    if (!siteKey) return;

    const removeWidget = () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Widget đã bị gỡ trước đó
        }
        widgetIdRef.current = null;
      }
    };

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile) return;
      removeWidget();
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: effectiveTheme,
        callback: (token: string) => onVerifyRef.current(token),
        "expired-callback": () => onExpireRef.current?.(),
        "error-callback": () => onExpireRef.current?.(),
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget);
      return () => {
        script?.removeEventListener("load", renderWidget);
        removeWidget();
      };
    }

    return () => {
      removeWidget();
    };
  }, [siteKey, effectiveTheme]);

  useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Widget chưa sẵn sàng để reset
      }
    }
  }, [resetKey]);

  if (!siteKey) {
    return (
      <p className="text-xs text-amber-600 dark:text-amber-400 text-center">
        Chưa cấu hình VITE_TURNSTILE_SITE_KEY trong .env
      </p>
    );
  }

  return <div ref={containerRef} className="flex justify-center min-h-[65px]" />;
}
