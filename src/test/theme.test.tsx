import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemePreferenceCard } from "@/components/ThemePreferenceCard";
import { ThemeProvider } from "@/context/ThemeContext";

function renderCard(vip: boolean) {
  return render(
    <ThemeProvider>
      <ThemePreferenceCard vip={vip} />
    </ThemeProvider>,
  );
}

describe("ThemePreferenceCard", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("mặc định theo hệ điều hành (sáng) khi chưa có lựa chọn", () => {
    renderCard(true);
    const light = screen.getByRole("button", { name: /Sáng/ });
    const dark = screen.getByRole("button", { name: /Tối/ });
    expect(light.getAttribute("aria-pressed")).toBe("true");
    expect(dark.getAttribute("aria-pressed")).toBe("false");
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });

  it("đổi sang Tối, lưu localStorage và cập nhật class html", () => {
    renderCard(true);
    fireEvent.click(screen.getByRole("button", { name: /Tối/ }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(screen.getByRole("button", { name: /Tối/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("đọc lại lựa chọn đã lưu và dùng đúng style VIP", () => {
    localStorage.setItem("theme", "dark");
    const { container } = renderCard(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(container.querySelector("#settings-theme")?.classList.contains("vip-panel")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Sáng/ }));
    expect(localStorage.getItem("theme")).toBe("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });
});
