import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { fmtEgp, fmtNumber } from "@/lib/format";
import { walletLabel, type CurrencyStatement, type InvWallet, type Statement } from "@/lib/wallets";

const NAMES: Record<string, string> = { EGP: "محفظة الجنيه", SAR: "محفظة الريال", USD: "محفظة الدولار" };

const n = (v: number) => fmtNumber(v, 2);

function Row({ label, value, sign, tone }: { label: string; value: number; sign: "+" | "−"; tone: string }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span dir="ltr" className={cn("font-semibold tabular-nums", tone)}>
        {sign} {n(value)}
      </span>
    </div>
  );
}

function WalletCard({ st, showOpening, destNames }: { st: CurrencyStatement; showOpening: boolean; destNames: Record<number, string> }) {
  // الوارد والصادر مفصّلين حسب الطرف التاني: كل فلوس جاية من فين ورايحة فين
  const incoming = st.details.filter((d) => d.kind === "tin" || d.kind === "iout");
  const outgoing = st.details.filter((d) => d.kind === "tout" || d.kind === "investment");
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">{NAMES[st.currency] ?? st.currency}</h3>
        <span className="text-xs text-muted-foreground">{st.currency}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        {showOpening && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">رصيد أول المدة</span>
            <span dir="ltr" className="font-semibold tabular-nums">{n(st.opening)}</span>
          </div>
        )}
        {st.details.filter((d) => d.kind === "income").map((d) => (
          <Row key={`s-${d.peer}`} label={`دخل من ${walletLabel(d.peer)}`} value={d.amount} sign="+" tone="text-emerald-600 dark:text-emerald-400" />
        ))}
        {incoming.map((d) => (
          <Row key={`i-${d.kind}-${d.peer}`} label={`وارد من ${walletLabel(d.peer, destNames)}`} value={d.amount} sign="+" tone={d.kind === "iout" ? "text-blue-600 dark:text-blue-400" : "text-amber-600 dark:text-amber-400"} />
        ))}
        {st.expenses !== 0 && <Row label="مصروفات" value={st.expenses} sign="−" tone="text-rose-600 dark:text-rose-400" />}
        {outgoing.map((d) => (
          <Row key={`o-${d.kind}-${d.peer}`} label={`محوّل إلى ${walletLabel(d.peer, destNames)}`} value={d.amount} sign="−" tone={d.kind === "investment" ? "text-blue-600 dark:text-blue-400" : "text-amber-600 dark:text-amber-400"} />
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 border-t pt-2">
        <span className="text-sm font-semibold">الرصيد</span>
        <span dir="ltr" className={cn("text-xl font-extrabold tabular-nums", st.closing < 0 && "text-rose-600 dark:text-rose-400")}>
          {n(st.closing)} <span className="text-xs font-semibold text-muted-foreground">{st.currency}</span>
        </span>
      </div>
    </Card>
  );
}

// كشف حساب كامل لكل محفظة (دخل / وارد / مصروفات / محوّل / الرصيد)
export function WalletStatements({
  statement,
  periodLabel,
  showOpening = false,
  destNames = {},
}: {
  statement: Statement;
  periodLabel?: string;
  showOpening?: boolean;
  destNames?: Record<number, string>;
}) {
  const cols = statement.currencies.length >= 3 ? "lg:grid-cols-3" : "";
  return (
    <div className="flex flex-col gap-3">
      {periodLabel && <p className="text-sm text-muted-foreground">{periodLabel}</p>}
      <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2", cols)}>
        {statement.currencies.map((st) => (
          <WalletCard key={st.currency} st={st} showOpening={showOpening} destNames={destNames} />
        ))}
      </div>
      {statement.hasForeign && (
        <p className="text-xs text-muted-foreground">
          الإجمالي بالجنيه تقريباً:{" "}
          <b dir="ltr" className="inline-block tabular-nums text-foreground">{fmtEgp(statement.closingEgpEstimate)} EGP</b> — تقديري (العملات الأجنبية بمتوسط أسعار تحويلاتك الفعلية (ومش بيتحسب لعملة لسه ما اتحوّلتش)).
        </p>
      )}
    </div>
  );
}

// أرصدة مختصرة (الصفحة الرئيسية)
export function WalletBalances({ statement, investments }: { statement: Statement; investments?: InvWallet[] }) {
  return (
    <Card className="gap-3 p-4">
      <h3 className="text-sm font-bold">معاك فعلاً دلوقتي</h3>
      <div className="grid grid-cols-2 gap-2">
        {statement.currencies.map((st) => (
          <div key={st.currency} className="rounded-lg border bg-muted/30 p-3">
            <div className="text-xs text-muted-foreground">{NAMES[st.currency] ?? st.currency}</div>
            <div dir="ltr" className={cn("mt-0.5 text-lg font-extrabold tabular-nums text-right", st.closing < 0 && "text-rose-600 dark:text-rose-400")}>
              {n(st.closing)} <span className="text-xs font-semibold text-muted-foreground">{st.currency}</span>
            </div>
          </div>
        ))}
      </div>
      {investments && investments.length > 0 && (
        <>
          <h3 className="mt-1 text-sm font-bold">في الاستثمار</h3>
          <div className="grid grid-cols-2 gap-2">
            {investments.map((w) => (
              <div key={w.key} className="rounded-lg border bg-muted/30 p-3">
                <div className="text-xs text-muted-foreground">{w.name}</div>
                <div dir="ltr" className="mt-0.5 text-right text-lg font-extrabold tabular-nums">
                  {n(w.closing)} <span className="text-xs font-semibold text-muted-foreground">{w.currency}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

// سطر مضغوط لبطاقات السنين والشهور: صف لكل عملة (دخل / مصروف / استثمار / الرصيد)
export function WalletStrip({ statement }: { statement: Statement }) {
  const head = "text-[11px] text-muted-foreground";
  return (
    <div className="grid grid-cols-[2.2rem_1fr_1fr_1fr_1.1fr] items-center gap-x-2 gap-y-1 text-xs">
      <span />
      <span className={head}>دخل</span>
      <span className={head}>مصروف</span>
      <span className={head}>استثمار</span>
      <span className={head}>الرصيد</span>
      {statement.currencies.map((st) => (
        <div key={st.currency} className="contents">
          <span className="font-bold">{st.currency}</span>
          <span className="tabular-nums text-emerald-600 dark:text-emerald-400">{n(st.income)}</span>
          <span className="tabular-nums text-rose-600 dark:text-rose-400">{n(st.expenses)}</span>
          <span className="tabular-nums text-blue-600 dark:text-blue-400">{n(st.investment)}</span>
          <span className={cn("font-bold tabular-nums", st.closing < 0 && "text-rose-600 dark:text-rose-400")}>{n(st.closing)}</span>
        </div>
      ))}
    </div>
  );
}
