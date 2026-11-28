import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fmtNumber } from "@/lib/format";
import { walletLabel, type InvWallet } from "@/lib/wallets";

const n = (v: number) => fmtNumber(v, 2);

function Line({ label, value, sign, tone }: { label: string; value: number; sign: "+" | "−"; tone: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span dir="ltr" className={cn("font-semibold tabular-nums", tone)}>{sign} {n(value)}</span>
    </div>
  );
}

// محافظ الاستثمار: كل وجهة محفظة بعملتها (رصيد أول المدة + إيداع − سحب = الرصيد)
export function InvestmentWallets({
  wallets,
  showOpening = false,
  periodLabel,
  destNames = {},
}: {
  wallets: InvWallet[];
  showOpening?: boolean;
  periodLabel?: string;
  destNames?: Record<number, string>;
}) {
  if (wallets.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold tracking-tight">محافظ الاستثمار</h2>
        <p className="text-sm text-muted-foreground">
          {periodLabel ?? "كل وجهة ليها رصيدها بعملتها: بيزيد بالإيداع وبينقص بالسحب."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {wallets.map((w) => {
          const ratio = w.target && w.target > 0 ? Math.max(0, Math.min(w.closing / w.target, 1)) : null;
          return (
            <Card key={w.key} className="gap-3 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold">{w.name}</h3>
                <span className="text-xs text-muted-foreground">{w.currency}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {showOpening && (
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">رصيد أول المدة</span>
                    <span dir="ltr" className="font-semibold tabular-nums">{n(w.opening)}</span>
                  </div>
                )}
                {w.details.filter((d) => d.dir === "in").map((d) => (
                  <Line key={`i-${d.peer}`} label={`وارد من ${walletLabel(d.peer, destNames)}`} value={d.amount} sign="+" tone="text-blue-600 dark:text-blue-400" />
                ))}
                {w.details.filter((d) => d.dir === "out").map((d) => (
                  <Line key={`o-${d.peer}`} label={`محوّل إلى ${walletLabel(d.peer, destNames)}`} value={d.amount} sign="−" tone="text-amber-600 dark:text-amber-400" />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 border-t pt-2">
                <span className="text-sm font-semibold">الرصيد</span>
                <span dir="ltr" className="text-xl font-extrabold tabular-nums">
                  {n(w.closing)} <span className="text-xs font-semibold text-muted-foreground">{w.currency}</span>
                </span>
              </div>
              {ratio !== null && (
                <div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full bg-blue-500" style={{ width: `${ratio * 100}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    الهدف: <span dir="ltr" className="inline-block tabular-nums">{n(w.target!)} {w.currency}</span> — وصلت <span dir="ltr" className="inline-block tabular-nums">{Math.round(ratio * 100)}%</span>
                  </p>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
