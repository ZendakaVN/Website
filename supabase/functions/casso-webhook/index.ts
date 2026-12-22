// ============================================================
// PAYOS - 1 EDGE FUNCTION CHO CẢ TẠO THANH TOÁN VÀ WEBHOOK
// URL: https://<project>.supabase.co/functions/v1/casso-webhook
//   - Tạo link thanh toán: POST + Authorization: Bearer <user token>, body { amount }
//   - Webhook PayOS:       POST body { code, desc, success, data, signature }
//                          (cũng nhận ?action=webhook)
// Webhook URL đặt trong my.payos.vn:
//   https://<project>.supabase.co/functions/v1/casso-webhook
// Secrets (khuyến nghị đặt trong Supabase > Edge Functions > Secrets):
//   PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY
// ============================================================
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";

// Giá trị mặc định của kênh thanh toán. Có thể ghi đè bằng Secrets ở trên.
const PAYOS_CLIENT_ID = Deno.env.get("PAYOS_CLIENT_ID") ?? "441e838b-d5cf-4bf3-9a2e-af1de0c09000";
const PAYOS_API_KEY = Deno.env.get("PAYOS_API_KEY") ?? "4e11f91b-1a7a-492b-aed1-751ac83bea90";
const PAYOS_CHECKSUM_KEY = Deno.env.get("PAYOS_CHECKSUM_KEY") ?? "4c3101d80cee0f941ad0df81d945b8fca0e7c4715df95a9acbb879c7ea0733b3";
const PAYOS_API = "https://api-merchant.payos.vn";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const MIN_AMOUNT = 10000;
const MAX_AMOUNT = 100000000;
const SITE_URL = "https://zendakavn.dpdns.org";

function corsHeaders(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  const base = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.length === 0) return { ...base, "Access-Control-Allow-Origin": "*" };
  if (ALLOWED_ORIGINS.includes(origin)) return { ...base, "Access-Control-Allow-Origin": origin };
  return base;
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

async function hmacSha256Hex(data: string, key: string) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(data));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sortObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return Object.keys(obj).sort().reduce((acc, key) => {
      acc[key] = sortObject(obj[key]);
      return acc;
    }, {} as Record<string, unknown>);
  }
  return value;
}

// Chuỗi dữ liệu kiểm tra chữ ký webhook theo tài liệu PayOS:
// sắp xếp key theo alphabet, nối dạng key1=value1&key2=value2...
function buildSignedData(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "";
  const obj = data as Record<string, unknown>;
  return Object.keys(obj)
    .sort()
    .map((key) => {
      let value: unknown = obj[key];
      if (value === null || value === undefined || value === "undefined" || value === "null") {
        value = "";
      }
      if (Array.isArray(value)) {
        value = JSON.stringify(value.map(sortObject));
      } else if (typeof value === "object") {
        value = JSON.stringify(sortObject(value));
      }
      return `${key}=${String(value)}`;
    })
    .join("&");
}

// ---------- TẠO LINK THANH TOÁN ----------
async function handleCreate(req: Request, body: Record<string, unknown> | null) {
  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      console.error("Missing Supabase env vars");
      return json(req, { success: false, message: "Hệ thống nạp tiền chưa được cấu hình" }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json(req, { success: false, message: "Bạn cần đăng nhập" }, 401);
    }
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return json(req, { success: false, message: "Bạn cần đăng nhập" }, 401);
    }

    const supabaseAuth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token);
    if (authError || !user) {
      return json(req, { success: false, message: "Phiên đăng nhập không hợp lệ" }, 401);
    }

    const amount = Math.floor(Number(body?.amount));
    if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      return json(
        req,
        { success: false, message: "Số tiền không hợp lệ (tối thiểu 10.000đ, tối đa 100.000.000đ)" },
        400,
      );
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    // Mã đơn hàng duy nhất cho PayOS (số nguyên).
    let orderCode = Date.now();
    for (let i = 0; i < 10; i++) {
      const { data: existing } = await supabaseAdmin
        .from("pending_deposits")
        .select("id")
        .eq("order_code", orderCode)
        .maybeSingle();
      if (!existing) break;
      orderCode += 1;
    }

    // Nội dung chuyển khoản: tối đa 9 ký tự theo giới hạn PayOS.
    const description = `NAP${String(orderCode).slice(-6)}`;

    const origin = req.headers.get("origin") ?? "";
    const baseUrl = /^https?:\/\//.test(origin) ? origin : SITE_URL;
    const returnUrl = `${baseUrl}/#card`;
    const cancelUrl = `${baseUrl}/#card`;

    const signatureData =
      `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
    const signature = await hmacSha256Hex(signatureData, PAYOS_CHECKSUM_KEY);

    const payosRes = await fetch(`${PAYOS_API}/v2/payment-requests`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": PAYOS_CLIENT_ID,
        "x-api-key": PAYOS_API_KEY,
      },
      body: JSON.stringify({
        orderCode,
        amount,
        description,
        returnUrl,
        cancelUrl,
        signature,
        items: [
          {
            name: `Nap tien ZendakaVN ${description}`,
            quantity: 1,
            price: amount,
          },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });

    const payosJson = await payosRes.json().catch(() => null);
    const link = payosJson?.data;
    if (!payosRes.ok || payosJson?.code !== "00" || !link) {
      console.error("payos create error:", payosRes.status, payosJson?.code, payosJson?.desc);
      return json(
        req,
        { success: false, message: payosJson?.desc || "Không tạo được mã thanh toán PayOS" },
        502,
      );
    }

    const { error: insertError } = await supabaseAdmin.from("pending_deposits").insert({
      user_id: user.id,
      code: `NAP-${orderCode}`,
      amount,
      status: "pending",
      order_code: orderCode,
      description,
      payment_link_id: link.paymentLinkId ?? null,
      checkout_url: link.checkoutUrl ?? null,
      qr_code: link.qrCode ?? null,
      bank_bin: link.bin ?? null,
      account_number: link.accountNumber ?? null,
      account_name: link.accountName ?? null,
      api_response: payosJson,
    });

    if (insertError) {
      console.error("pending_deposits insert error:", insertError.message);
      // Hủy link vừa tạo để tránh mã treo không có phiếu theo dõi.
      await fetch(`${PAYOS_API}/v2/payment-requests/${orderCode}/cancel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": PAYOS_CLIENT_ID,
          "x-api-key": PAYOS_API_KEY,
        },
        body: JSON.stringify({ cancellationReason: "Không lưu được phiếu nạp" }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      return json(req, { success: false, message: "Không lưu được giao dịch" }, 500);
    }

    console.log("payos create:", { orderCode, amount, userId: user.id });

    return json(req, {
      success: true,
      data: {
        orderCode,
        amount: link.amount ?? amount,
        description: link.description ?? description,
        bin: link.bin ?? "",
        accountNumber: link.accountNumber ?? "",
        accountName: link.accountName ?? "",
        checkoutUrl: link.checkoutUrl ?? "",
        qrCode: link.qrCode ?? "",
        paymentLinkId: link.paymentLinkId ?? "",
      },
    });
  } catch (error) {
    console.error("payos create error:", error instanceof Error ? error.message : String(error));
    return json(req, { success: false, message: "Có lỗi xảy ra, vui lòng thử lại" }, 500);
  }
}

// ---------- WEBHOOK THANH TOÁN ----------
async function handleWebhook(req: Request, body: Record<string, unknown> | null) {
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      console.error("Missing Supabase env vars");
      return json(req, { success: false, message: "Server not configured" }, 500);
    }

    const data = body?.data ?? {};
    const signature = String(body?.signature ?? "");
    const expected = await hmacSha256Hex(buildSignedData(data), PAYOS_CHECKSUM_KEY);

    if (!signature || !timingSafeEqual(signature.toLowerCase(), expected.toLowerCase())) {
      console.error("payos webhook: invalid signature");
      return json(req, { success: false, message: "Invalid signature" }, 400);
    }

    const tx = data as Record<string, unknown>;

    // Dữ liệu test hoặc giao dịch chưa thành công: xác nhận đã nhận, không cộng tiền.
    if (body?.success !== true || tx.code !== "00") {
      console.log("payos webhook: ignored", body?.code, tx.code, tx.orderCode);
      return json(req, { success: true, result: "ignored" });
    }

    const orderCode = Number(tx.orderCode);
    const amount = Number(tx.amount);
    if (!Number.isFinite(orderCode) || !Number.isFinite(amount) || amount <= 0) {
      return json(req, { success: true, result: "ignored" });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const { data: result, error } = await supabaseAdmin.rpc("finalize_payos_deposit", {
      _order_code: orderCode,
      _amount: amount,
      _reference: String(tx.reference ?? ""),
      _api: body,
    });

    if (error) {
      console.error("finalize_payos_deposit error:", error.message);
      return json(req, { success: false, message: "Database error" }, 500);
    }

    console.log("payos webhook:", { orderCode, amount, result });
    return json(req, { success: true, result });
  } catch (error) {
    console.error("payos webhook error:", error instanceof Error ? error.message : String(error));
    return json(req, { success: false, message: "Internal error" }, 500);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json(req, { success: false, message: "Method not allowed" }, 405);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(req, { success: false, message: "Invalid body" }, 400);
  }

  const url = new URL(req.url);
  const payload = body as Record<string, unknown>;
  const isWebhook =
    url.searchParams.get("action") === "webhook" ||
    ("signature" in payload && "data" in payload && typeof payload.data === "object");

  if (isWebhook) {
    return handleWebhook(req, payload);
  }
  return handleCreate(req, payload);
});
