import { useEffect, useMemo, useState } from "react";
import { AppShell } from "./AppShell";
import { Receipt, CreditCard, ShoppingBag, Dices, Wallet, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { formatVND } from "@/data/discount";

type Tab = "all" | "card" | "robux" | "game" | "other";

interface Tx {
  id: string;
  type: string;
  amount: number;
  description: string | null;
  status: string | null;
  created_at: string;
}

interface CardRow {
  id: string;
  network: string;
  denomination: number;
  credited_amount: number | null;
  discount_rate: number | null;
  serial: string;
  status: string;
  failure_reason?: string | null;
  created_at: string;
}

const LABELS: Record<string, string> = {
  robux_purchase: "Mua Robux",
  game_bet: "Đặt cược mini game",
  game_win: "Thắng mini game",
  adjustment: "Điều chỉnh số dư",
  giveaway_win: "Thắng Giveaway",
  checkin: "Điểm danh hàng ngày",
  auto_checkin: "Gói auto điểm danh",
  refund: "Hoàn tiền",
};

// Chia giao dịch vào 4 nhóm: nạp thẻ, mua Robux, mini game, khác.
function categoryOf(type: string): Exclude<Tab, "all"> {
  if (type === "card_recharge") return "card";
  if (type === "robux_purchase") return "robux";
  if (type === "game_bet" || type === "game_win") return "game";
  return "other";
}

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "card", label: "Nạp thẻ" },
  { key: "robux", label: "Mua Robux" },
  { key: "game", label: "Mini game" },
  { key: "other", label: "Khác" },
];

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN");
}

export default function TransactionsPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [txs, setTxs] = useState<Tx[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("all");

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user) return;
    let alive = true;

    const loadCards = async (): Promise<CardRow[]> => {
      const rpcRes = await (supabase.rpc as unknown as (
        fn: string
      ) => Promise<{ data: unknown; error: { message: string } | null }>)("get_my_card_recharges");
      if (!rpcRes.error && Array.isArray(rpcRes.data)) return rpcRes.data as CardRow[];
      const { data } = await supabase
        .from("card_recharges")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      return (data as CardRow[]) ?? [];
    };

    const load = async () => {
      const [{ data: txData }, cardRows] = await Promise.all([
        supabase
          .from("transactions")
          .select("id,type,amount,description,status,created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
        loadCards(),
      ]);
      if (!alive) return;
      setTxs((txData as Tx[]) ?? []);
      setCards(cardRows);
      setIsLoading(false);
    };

    load();
    const poll = setInterval(() => { load(); }, 15_000);

    const ch = supabase
      .channel(`my-transactions-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions", filter: `user_id=eq.${user.id}` },
        () => { load(); }
      )
      .subscribe();

    return () => {
      alive = false;
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [user]);

  // Thẻ nạp lấy từ bảng thẻ, nên không lặp lại giao dịch card_recharge.
  const otherTxs = useMemo(() => txs.filter((t) => t.type !== "card_recharge"), [txs]);

  const counts = useMemo(() => {
    const c = { all: cards.length + otherTxs.length, card: cards.length, robux: 0, game: 0, other: 0 };
    otherTxs.forEach((t) => { c[categoryOf(t.type)] += 1; });
    return c;
  }, [cards, otherTxs]);

  const shownTxs = useMemo(
    () => (tab === "all" || tab === "card" ? [] : otherTxs.filter((t) => categoryOf(t.type) === tab)),
    [otherTxs, tab]
  );
  const shownCards = tab === "all" || tab === "card" ? cards : [];

  // Gộp và sắp theo thời gian mới nhất.
  const rows = useMemo(() => {
    const list = [
      ...shownCards.map((c) => ({ kind: "card" as const, at: c.created_at, card: c })),
      ...shownTxs.map((t) => ({ kind: "tx" as const, at: t.created_at, tx: t })),
    ];
    return list.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [shownCards, shownTxs]);

  return (
    <AppShell>
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="flex items-center gap-2 mb-4">
          <Receipt className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-display font-bold">Lịch sử giao dịch</h1>
        </div>

        <div className="flex gap-2 mb-5 overflow-x-auto pb-1 [&::-webkit-scrollbar]:h-0">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-xl text-sm font-semibold border transition-all ${
                tab === t.key
                  ? "bg-primary/15 border-primary/40 text-primary"
                  : "bg-secondary/30 border-transparent text-muted-foreground hover:border-border"
              }`}
            >
              {t.label} ({counts[t.key]})
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-primary/50" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-center py-10 text-muted-foreground">Chưa có giao dịch nào.</p>
        ) : (
          <div className="space-y-2">
            {rows.map((r) => {
              if (r.kind === "card") {
                const c = r.card;
                const ok = c.status === "success" || c.status === "completed";
                const fail = c.status === "failed";
                const Icon = ok ? CheckCircle2 : fail ? XCircle : Loader2;
                const cls = ok ? "text-success" : fail ? "text-destructive" : "text-warning animate-spin";
                return (
                  <div key={`card-${c.id}`} className="glass-card p-4 flex items-center gap-3">
                    <Icon className={`w-6 h-6 shrink-0 ${cls}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-primary shrink-0" />
                          {c.network} · Mệnh giá {formatVND(c.denomination)}
                        </span>
                        <span className={`text-xs sm:text-sm font-bold whitespace-nowrap ${ok ? "text-success" : "text-muted-foreground"}`}>
                          {ok ? `+${formatVND(c.credited_amount ?? 0)}` : fail ? "0₫" : "Chờ cộng tiền"}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {ok ? `Nhận được ${formatVND(c.credited_amount ?? 0)}` : fail ? "Thẻ không hợp lệ" : "Đang chờ duyệt"}
                        {ok ? ` · Chiết khấu ${c.discount_rate ?? 0}%` : ""}
                      </div>
                      {fail && c.failure_reason && (
                        <div className="text-[11px] text-destructive">{c.failure_reason}</div>
                      )}
                      <div className="text-[11px] text-muted-foreground">Nạp lúc {formatTime(c.created_at)}</div>
                    </div>
                  </div>
                );
              }

              const t = r.tx;
              const cat = categoryOf(t.type);
              const CatIcon = cat === "robux" ? ShoppingBag : cat === "game" ? Dices : Wallet;
              const positive = t.amount >= 0;
              const pending = t.status === "pending" || t.status === "processing";
              return (
                <div key={`tx-${t.id}`} className="glass-card p-4 flex items-center gap-3">
                  <CatIcon className="w-6 h-6 shrink-0 text-primary" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{LABELS[t.type] ?? t.type}</span>
                      <span className={`text-xs sm:text-sm font-bold whitespace-nowrap ${positive ? "text-success" : "text-destructive"}`}>
                        {positive ? "+" : ""}{formatVND(t.amount)}
                      </span>
                    </div>
                    {t.description && (
                      <div className="text-xs text-muted-foreground truncate">{t.description}</div>
                    )}
                    <div className="text-[11px] text-muted-foreground">
                      {formatTime(t.created_at)}
                      {pending ? " · Đang xử lý" : t.status === "failed" ? " · Thất bại" : ""}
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
