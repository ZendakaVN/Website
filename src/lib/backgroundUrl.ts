// Kiểm tra link hình nền phải đúng đuôi file ảnh/video cho phép mới được lưu và hiển thị.
// Ảnh: jpg, jpeg, png, webp, gif, bmp, avif.
// Video: mp4, webm, mov, m4v.
// Mọi đuôi khác (.exe, .html, .php, .svg, không đuôi...) đều bị từ chối.
// Mục đích: chặn file lạ/virus đội lốt link hình nền.

export const BACKGROUND_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"] as const;
export const BACKGROUND_VIDEO_EXTENSIONS = ["mp4", "webm", "mov", "m4v"] as const;

export type BackgroundKind = "image" | "video" | null;

function pathOf(url: string): string | null {
  const trimmed = url.trim();
  // Link nội bộ do máy chủ trả về, ví dụ: /backgrounds/user-123.webp
  if (trimmed.startsWith("/backgrounds/")) {
    return trimmed.split(/[?#]/)[0];
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.pathname;
  } catch {
    return null;
  }
}

export function getBackgroundKind(url: string | null | undefined): BackgroundKind {
  if (!url || typeof url !== "string" || url.trim() === "") return null;
  const pathname = pathOf(url);
  if (!pathname) return null;

  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const match = decoded.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!match) return null;

  const ext = match[1];
  if ((BACKGROUND_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return "image";
  if ((BACKGROUND_VIDEO_EXTENSIONS as readonly string[]).includes(ext)) return "video";
  return null;
}

export function isAllowedBackgroundUrl(url: string | null | undefined): boolean {
  return getBackgroundKind(url) !== null;
}

export function isVideoBackgroundUrl(url: string | null | undefined): boolean {
  return getBackgroundKind(url) === "video";
}

export function isImageBackgroundUrl(url: string | null | undefined): boolean {
  return getBackgroundKind(url) === "image";
}
