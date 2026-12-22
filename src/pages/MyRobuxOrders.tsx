import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "./AppShell";
import { formatVND } from "@/data/discount";
import { ShoppingBag, CheckCircle2, XCircle, Loader2, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useVipTheme } from "@/context/VipThemeContext";
import { VipEmptyState, VipLoading, VipPageHeader, VipPanel, VipStat, VipStatusPill } from "@/components/vip/ui";

interface Order {
  id: string;
  roblox_username: string;
  package_robux: number;
  price: number;
  status: string;
  seen_by_admin: boolean;
  failure_reason: string | null;
  created_at: string;
}

export default function MyRobuxOrders() {
  const { active: vip } = useVipTheme();
  const { user, loading: authLoading } = useAuth(); // Destructure authLoading
  const navigate = useNavigate();
  const [items, setItems] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const prev = useRef<Record<string, Order>>({});
  const firstLoad = useRef(true);

  useEffect(() => {
    if (authLoading) return; // Wait for authentication to complete
    if (!user) { navigate("/auth"); return; } // Navigate to auth if user is not logged in after authLoading is false

    const load = async () => {
      const { data } = await supabase
        .from("robux_orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      const list = (data as Order[]) ?? [];
      if (!firstLoad.current) {
        list.forEach((o) => {
          const old = prev.current[o.id];
          if (old) {
            if (!old.seen_by_admin && o.seen_by_admin && o.status !== "completed" && o.status !== "failed") {
              toast.info(`👀 Admin đã xem đơn ${o.package_robux.toLocaleString()} Robux của bạn`);
            }
            if (old.status !== "completed" && o.status === "completed") {
              toast.success(`✅ Nạp thành công ${o.package_robux.toLocaleString()} Robux!`);
            }
            if (old.status !== "failed" && o.status === "failed") {
              toast.error(`❌ Đơn ${o.package_robux.toLocaleString()} Robux thất bại — đã hoàn tiền`);
            }
          }
        });
      }
      list.forEach((o) => { prev.current[o.id] = o; });
      firstLoad.current = false;
      setItems(list);
      setLoading(false);
    };
    load();
    const ch = supabase.channel("my-robux")
      .on("postgres_changes", { event: "*", schema: "public", table: "robux_orders", filter: `user_id=eq.${user.id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, navigate, authLoading]); // Add authLoading to dependencies

  if (vip) {
    const done = items.filter((o) => o.status === "completed").length;
    const pending = items.filter((o) => o.status !== "completed" && o.status !== "failed").length;
    const failed = items.filter((o) => o.status === "failed").length;
    return (
      <AppShell>
        <div className="vip-page vip-page-narrow">
          <VipPageHeader
            icon={ShoppingBag}
            eyebrow="Theo dõi đơn hàng"
            title={<>Đơn <span className="vip-text-gold">Robux</span> của bạn</>}
            description="Trạng thái đơn được cập nhật realtime khi admin xử lý."
            actions={
              <Link to="/" state={{ scrollTo: "robux" }} className="vip-btn vip-btn-gold vip-btn-sm">
                Mua Robux
              </Link>
            }
          />

          <div className="vip-stats-grid">
            <VipStat icon={ShoppingBag} tone="gold" label="Tất cả đơn" value={items.length} />
            <VipStat icon={CheckCircle2} tone="emerald" label="Thành công" value={done} />
            <VipStat icon={Loader2} tone="violet" label="Đang xử lý" value={pending} />
            <VipStat icon={XCircle} tone="rose" label="Thất bại" value={failed} />
          </div>

          <VipPanel icon={ShoppingBag} title="Danh sách đơn Robux" subtitle="Nhấn cập nhật ở trang chủ nếu muốn đặt thêm đơn mới.">
            {loading ? (
              <VipLoading label="Đang tải đơn Robux..." rows={3} />
            ) : items.length === 0 ? (
              <VipEmptyState
                icon={ShoppingBag}
                title="Chưa có đơn Robux nào"
                description="Chọn gói Robux phù hợp và đặt đơn đầu tiên của bạn."
                action={
                  <Link to="/" state={{ scrollTo: "robux" }} className="vip-btn vip-btn-gold vip-btn-sm">
                    Đặt mua Robux
                  </Link>
                }
              />
            ) : (
              <div className="vip-order-list">
                {items.map((o) => {
                  const doneOrder = o.status === "completed";
                  const failOrder = o.status === "failed";
                  return (
                    <article key={o.id} className="vip-order-card">
                      <div className="vip-order-head">
                        <div className="vip-order-title">
                          {doneOrder ? (
                            <CheckCircle2 className="text-success" aria-hidden="true" />
                          ) : failOrder ? (
                            <XCircle className="text-destructive" aria-hidden="true" />
                          ) : (
                            <Loader2 className="text-warning animate-spin" aria-hidden="true" />
                          )}
                          {o.package_robux.toLocaleString()} Robux
                        </div>
                        <span className="vip-order-price">{formatVND(o.price)}</span>
                      </div>
                      <div className="vip-order-meta">
                        <VipStatusPill tone={doneOrder ? "success" : failOrder ? "danger" : "warning"}>
                          {doneOrder ? "Hoàn thành" : failOrder ? "Thất bại" : o.seen_by_admin ? "Đang xử lý" : "Đang chờ"}
                        </VipStatusPill>
                        <VipStatusPill tone={o.seen_by_admin ? "gold" : "muted"}>
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          {o.seen_by_admin ? "Admin đã xem" : "Chưa xem"}
                        </VipStatusPill>
                        <span>{new Date(o.created_at).toLocaleString("vi-VN")}</span>
                      </div>
                      <div className="vip-order-sub">Tài khoản nhận: {o.roblox_username}</div>
                      {o.failure_reason && (
                        <div className="vip-order-reason">
                          <strong>Lý do thất bại:</strong> {o.failure_reason} <em>(đã hoàn tiền)</em>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </VipPanel>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="flex items-center gap-2 mb-6">
          <ShoppingBag className="w-6 h-6 text-accent" />
          <h1 className="text-2xl font-display font-bold">Đơn Robux của bạn</h1>
        </div>

        {loading ? (
          <p className="text-center py-10 text-muted-foreground">Đang tải...</p>
        ) : items.length === 0 ? (
          <p className="text-center py-10 text-muted-foreground">Chưa có đơn nào.</p>
        ) : (
          <div className="space-y-2">
            {items.map((o) => {
              const Icon = o.status === "completed" ? CheckCircle2 : o.status === "failed" ? XCircle : Loader2;
              const cls = o.status === "completed" ? "text-success" : o.status === "failed" ? "text-destructive" : "text-warning animate-spin";
              return (
                <div key={o.id} className="glass-card p-4">
                  <div className="flex items-center gap-3">
                    <Icon className={`w-6 h-6 shrink-0 ${cls}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold">{o.package_robux.toLocaleString()} Robux</span>
                        <span className="font-bold text-primary">{formatVND(o.price)}</span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">{o.roblox_username}</div>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <Badge variant={o.seen_by_admin ? "default" : "outline"} className="text-[10px] gap-1">
                          <Eye className="w-3 h-3" />
                          {o.seen_by_admin ? "Admin đã xem" : "Chưa xem"}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(o.created_at).toLocaleString("vi-VN")}
                        </span>
                      </div>
                      {o.failure_reason && (
                        <div className="mt-2 text-xs text-destructive bg-destructive/10 px-2 py-1.5 rounded-md">
                          <strong>Lý do thất bại:</strong> {o.failure_reason} <em>(đã hoàn tiền)</em>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
