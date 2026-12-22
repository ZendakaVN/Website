import { useEffect, useState } from "react";

// Mục lục tự đọc tiêu đề các mục trong nội dung pháp lý (chỉ hiện trên màn hình lớn).
export function VipLegalToc() {
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>(".vip-legal-body section"));
    setItems(
      sections.map((section, index) => {
        const heading = section.querySelector("h2")?.textContent?.trim();
        return heading || `Mục ${index + 1}`;
      }),
    );
  }, []);

  if (items.length === 0) return null;

  return (
    <aside className="vip-legal-toc" aria-label="Mục lục">
      <span className="vip-legal-toc-title">Mục lục</span>
      {items.map((label, index) => (
        <button
          key={`${label}-${index}`}
          type="button"
          onClick={() => {
            const sections = document.querySelectorAll<HTMLElement>(".vip-legal-body section");
            sections[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          {label}
        </button>
      ))}
    </aside>
  );
}
