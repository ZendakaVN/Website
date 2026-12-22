import { describe, it, expect } from "vitest";
import { evaluateVipStatus } from "@/lib/vip";

// Kiểm tra logic xác thực VIP phía client: fail closed khi dữ liệu thiếu/sai.
describe("evaluateVipStatus — fail closed", () => {
  const serverTime = "2026-12-21T10:00:00.000Z";

  it("chấp nhận VIP còn hạn khi server trả đủ dữ liệu", () => {
    const res = evaluateVipStatus({
      is_vip: true,
      vip_until: "2027-01-20T10:00:00.000Z",
      server_time: serverTime,
    });
    expect(res.isVip).toBe(true);
    expect(res.vipUntil).toBe("2027-01-20T10:00:00.000Z");
  });

  it("từ chối khi is_vip không đúng kiểu boolean true", () => {
    expect(evaluateVipStatus({ is_vip: "true", vip_until: "2027-01-20T10:00:00.000Z", server_time: serverTime }).isVip).toBe(false);
    expect(evaluateVipStatus({ is_vip: 1, vip_until: "2027-01-20T10:00:00.000Z", server_time: serverTime }).isVip).toBe(false);
  });

  it("từ chối VIP hết hạn theo giờ server", () => {
    expect(evaluateVipStatus({ is_vip: true, vip_until: serverTime, server_time: serverTime }).isVip).toBe(false);
    expect(evaluateVipStatus({ is_vip: true, vip_until: "2026-12-01T00:00:00.000Z", server_time: serverTime }).isVip).toBe(false);
  });

  it("từ chối khi thiếu vip_until/server_time hoặc dữ liệu hỏng", () => {
    expect(evaluateVipStatus({ is_vip: true, server_time: serverTime }).isVip).toBe(false);
    expect(evaluateVipStatus({ is_vip: true, vip_until: "not-a-date", server_time: serverTime }).isVip).toBe(false);
    expect(evaluateVipStatus({ is_vip: true, vip_until: "2027-01-20T10:00:00.000Z" }).isVip).toBe(false);
    expect(evaluateVipStatus(null).isVip).toBe(false);
    expect(evaluateVipStatus("vip").isVip).toBe(false);
  });
});
