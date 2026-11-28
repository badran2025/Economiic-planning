import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fmtEgp, fmtNumber } from "@/lib/format";
import type { WalletsSummary } from "@/lib/queries";

const NAMES: Record<string, string> = { EGP: "جنيه مصري", SAR: "ريال سعودي", USD: "دولار" };

// المتبقّي الفعلي: رصيد كل عملة لوحدها (اللي معاك بالريال ريال، واللي بالجنيه جنيه)
export function WalletsCard({ data, compact = false }: { data: WalletsSummary; compact?: boolean }) {
  return (
    <Card className={cn("gap-3", compact ? "p-4" : "p-5")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold">المتبقّي معاك فعلاً</h3>
        <span className="text-xs text-muted-foreground">رصيد كل عملة لوحدها</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {data.wallets.map((w) => (
          <div key={w.currency} className="rounded-lg border bg-muted/30 p-3">
            <div className="text-xs text-muted-foreground">{NAMES[w.currency] ?? w.currency}</div>
            <div
              className={cn(
                "mt-0.5 text-xl font-extrabold tabular-nums",
                w.balance < 0 && "text-rose-600 dark:text-rose-400"
              )}
            >
              {fmtNumber(w.balance)} <span className="text-xs font-semibold text-muted-foreground">{w.currency}</span>
            </div>
            {w.estimated && w.balance !== 0 && (
              <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                ≈ {fmtEgp(w.egpValue)} EGP <span className="opacity-70">(تقديري)</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
        <span className="text-muted-foreground">
          الإجمالي بالجنيه{data.hasEstimate ? " (يشمل تقدير للعملات اللي لسه ما اتحوّلتش)" : ""}
        </span>
        <span className="text-base font-extrabold tabular-nums">{fmtEgp(data.totalEgp)} EGP</span>
      </div>
    </Card>
  );
}
