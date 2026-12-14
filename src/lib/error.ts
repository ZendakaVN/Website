// Lấy thông báo lỗi từ nhiều kiểu dữ liệu khác nhau được ném ra
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string" && message.trim() !== "") return message;
  }
  return "Đã xảy ra lỗi";
}
