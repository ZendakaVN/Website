import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatVND } from "@/data/discount";
import { History, ArrowDown, ArrowUp, Loader2, SlidersHorizontal, Check } from "lucide-react";

type Tab = "all" | "card" | "robux" | "game" | "other";

const CATEGORIES: { key: Tab; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "card", label: "Nạp thẻ" },
  { key: "robux", label: "Mua Robux" },
  { key: "game", label: "Mini game" },
  { key: "other", label: "Khác" },
];

// Chia giao dịch vào 4 nhóm: nạp thẻ, mua Robux, mini game, khác.
function categoryOf(type: string): Exclude<Tab, "all"> {
  if (type === "card_recharge") return "card";
  if (type === "robux_purchase") return "robux";
  if (type === "game_bet" || type === "game_win") return "game";
  return "other";
}

interface Tx {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  created_at: string;
}

const LABELS: Record<string, string> = {
  card_recharge: "Nạp thẻ",
  robux_purchase: "Mua Robux",
  game_bet: "Đặt cược",
  game_win: "Thắng game",
  adjustment: "Điều chỉnh",
};

export function TransactionHistory() {
  const { user } = useAuth();
  const [items, setItems] = useState<Tx[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setIsLoading(true);
      const { data } = await supabase
        .from("transactions")
        .select("id,type,amount,description,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(15);
      setItems((data as Tx[]) ?? []);
      setIsLoading(false);
    };
    load();
    const ch = supabase.channel("hist")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "transactions", filter: `user_id=eq.${user.id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  const shown = tab === "all" ? items : items.filter((t) => categoryOf(t.type) === tab);

  return (
    <div className="glass-card p-5 sm:p-6 flex flex-col h-full max-h-[450px] xl:col-span-2">
      <div className="flex items-center gap-2 mb-4 relative">
        <History className="w-5 h-5 text-primary" />
        <h3 className="font-display font-bold text-lg flex-1">Lịch sử giao dịch</h3>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Chọn thể loại giao dịch"
          aria-expanded={open}
          className={`w-8 h-8 shrink-0 rounded-full border flex items-center justify-center transition-all ${
            open || tab !== "all"
              ? "bg-primary/15 border-primary/40 text-primary"
              : "bg-secondary/30 border-transparent text-muted-foreground hover:border-border"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        {open && (
          <div className="absolute right-0 top-full mt-2 z-20 w-44 rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl p-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => { setTab(c.key); setOpen(false); }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                  tab === c.key ? "bg-primary/15 text-primary" : "text-foreground hover:bg-secondary/50"
                }`}
              >
                <span>{c.label}</span>
                {tab === c.key && <Check className="w-4 h-4 shrink-0" />}
              </button>
            ))}
          </div>
        )}
      </div>
      {tab !== "all" && (
        <div className="mb-3 -mt-1 text-xs text-muted-foreground">
          Đang xem: <span className="font-semibold text-foreground">{CATEGORIES.find((c) => c.key === tab)?.label}</span>
        </div>
      )}
      {!user ? (
        <p className="text-sm text-muted-foreground text-center py-6 flex-1 flex items-center justify-center">Đăng nhập để xem lịch sử của bạn.</p>
      ) : isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary/50" />
        </div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6 flex-1 flex items-center justify-center">Chưa có giao dịch nào.</p>
      ) : (
        <div className="space-y-2 flex-1 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-primary/20 [&::-webkit-scrollbar-thumb]:rounded-full">
          {shown.map((t) => {
            const positive = t.amount >= 0;
            return (
              <div key={t.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-secondary/30">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${positive ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}>
                  {positive ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{LABELS[t.type] ?? t.type}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{t.description}</div>
                </div>
                <div className={`text-sm font-bold whitespace-nowrap ${positive ? "text-success" : "text-destructive"}`}>
                  {positive ? "+" : ""}{formatVND(t.amount)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
